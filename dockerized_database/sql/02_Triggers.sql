DELIMITER $$

-- 1. Cancel a trip and release its resources, without deleting history.
CREATE TRIGGER trg_after_cancelar_corrida
AFTER UPDATE ON Trip
FOR EACH ROW
BEGIN
    IF NEW.status = 'CANCELLED' AND OLD.status <> 'CANCELLED' THEN

        -- Preserve the previous ticket state for automatic cancellations.
        INSERT INTO Ticket_History (
            id_ticket, previous_id_trip, previous_seat_number,
            previous_origin_stop_order, previous_destination_stop_order,
            previous_base_fare, previous_id_discount,
            previous_discount_percentage, previous_final_fare, previous_status
        )
        SELECT id_ticket, id_trip, seat_number,
               origin_stop_order, destination_stop_order,
               base_fare, id_discount,
               applied_discount_percentage, final_fare, status
        FROM Ticket
        WHERE id_trip = NEW.id_trip
          AND status IN ('ISSUED', 'CONFIRMED');

        UPDATE Ticket
        SET status = 'CANCELLED',
            cancelled_at = CURRENT_TIMESTAMP
        WHERE id_trip = NEW.id_trip
          AND status IN ('ISSUED', 'CONFIRMED');

        UPDATE Trip_Driver
        SET unassigned_at = CURRENT_TIMESTAMP
        WHERE id_trip = NEW.id_trip AND unassigned_at IS NULL;

        UPDATE Trip_Bus
        SET unassigned_at = CURRENT_TIMESTAMP
        WHERE id_trip = NEW.id_trip AND unassigned_at IS NULL;

        UPDATE Platform_Assignment pa
        JOIN Trip_Stop ts ON ts.id_trip_stop = pa.id_trip_stop
        SET pa.status = 'CANCELLED'
        WHERE ts.id_trip = NEW.id_trip
          AND pa.status IN ('SCHEDULED', 'OCCUPIED');

        -- Luggage obtains its trip through Ticket, rather than duplicating it.
        UPDATE Luggage l
        JOIN Ticket t ON t.id_ticket = l.id_ticket
        SET l.status = 'RETURN_PENDING'
        WHERE t.id_trip = NEW.id_trip AND l.status = 'DOCUMENTED';

        -- Any refund is recorded separately by the API; no refund policy
        -- is defined in the assignment.
    END IF;
END$$

-- 2a. Prevent overlapping seats when issuing a ticket.
CREATE TRIGGER trg_before_boleto_traslape_insert
BEFORE INSERT ON Ticket
FOR EACH ROW
BEGIN
    IF NEW.status IN ('ISSUED', 'CONFIRMED') THEN
        IF EXISTS (
            SELECT 1
            FROM Ticket t
            WHERE t.id_trip = NEW.id_trip
              AND t.seat_number = NEW.seat_number
              AND t.status IN ('ISSUED', 'CONFIRMED')
              AND NEW.origin_stop_order < t.destination_stop_order
              AND NEW.destination_stop_order > t.origin_stop_order
        ) THEN
            SIGNAL SQLSTATE '45000'
                SET MESSAGE_TEXT = 'Seat is already occupied for the requested interval';
        END IF;
    END IF;
END$$

-- 2b. Same validation when modifying an existing ticket; exclude itself.
CREATE TRIGGER trg_before_boleto_traslape_update
BEFORE UPDATE ON Ticket
FOR EACH ROW
BEGIN
    IF NEW.status IN ('ISSUED', 'CONFIRMED') THEN
        IF EXISTS (
            SELECT 1
            FROM Ticket t
            WHERE t.id_ticket <> OLD.id_ticket
              AND t.id_trip = NEW.id_trip
              AND t.seat_number = NEW.seat_number
              AND t.status IN ('ISSUED', 'CONFIRMED')
              AND NEW.origin_stop_order < t.destination_stop_order
              AND NEW.destination_stop_order > t.origin_stop_order
        ) THEN
            SIGNAL SQLSTATE '45000'
                SET MESSAGE_TEXT = 'Seat is already occupied for the requested interval';
        END IF;
    END IF;
END$$

-- 3. Validate license, overlapping trips and eight hours of rest.
CREATE TRIGGER trg_before_asignar_conductor
BEFORE INSERT ON Trip_Driver
FOR EACH ROW
BEGIN
    DECLARE v_departure DATETIME;
    DECLARE v_arrival DATETIME;
    DECLARE v_expiration DATE;

    IF NEW.unassigned_at IS NULL THEN
        SELECT scheduled_departure, scheduled_arrival
        INTO v_departure, v_arrival
        FROM Trip WHERE id_trip = NEW.id_trip;

        SELECT license_expiration INTO v_expiration
        FROM Driver WHERE id_driver = NEW.id_driver;

        IF v_departure IS NULL OR v_arrival IS NULL THEN
            SIGNAL SQLSTATE '45000'
                SET MESSAGE_TEXT = 'Trip does not exist';
        END IF;

        IF v_expiration IS NULL OR v_expiration < DATE(v_arrival) THEN
            SIGNAL SQLSTATE '45000'
                SET MESSAGE_TEXT = 'Driver license is not valid through scheduled arrival';
        END IF;

        IF EXISTS (
            SELECT 1
            FROM Trip_Driver td
            JOIN Trip t ON t.id_trip = td.id_trip
            WHERE td.id_driver = NEW.id_driver
              AND td.id_trip <> NEW.id_trip
              AND t.status <> 'CANCELLED'
              AND (td.unassigned_at IS NULL OR
                   (t.status = 'COMPLETED' AND td.unassigned_at >= t.scheduled_arrival))
              AND v_departure < t.scheduled_arrival
              AND v_arrival > t.scheduled_departure
        ) THEN
            SIGNAL SQLSTATE '45000'
                SET MESSAGE_TEXT = 'Driver has an overlapping trip';
        END IF;

        -- Check rest both before and after the proposed trip.
        IF EXISTS (
            SELECT 1
            FROM Trip_Driver td
            JOIN Trip t ON t.id_trip = td.id_trip
            WHERE td.id_driver = NEW.id_driver
              AND td.id_trip <> NEW.id_trip
              AND t.status <> 'CANCELLED'
              AND (td.unassigned_at IS NULL OR
                   (t.status = 'COMPLETED' AND td.unassigned_at >= t.scheduled_arrival))
              AND (
                   (t.scheduled_arrival <= v_departure
                    AND v_departure < DATE_ADD(t.scheduled_arrival, INTERVAL 8 HOUR))
                   OR
                   (v_arrival <= t.scheduled_departure
                    AND t.scheduled_departure < DATE_ADD(v_arrival, INTERVAL 8 HOUR))
              )
        ) THEN
            SIGNAL SQLSTATE '45000'
                SET MESSAGE_TEXT = 'Driver requires at least 8 hours of rest between trips';
        END IF;
    END IF;
END$$

-- 4. Validate maximum simultaneous scheduled platform occupancy.
CREATE TRIGGER trg_before_asignar_anden
BEFORE INSERT ON Platform_Assignment
FOR EACH ROW
BEGIN
    DECLARE v_capacity INT;

    IF NEW.status IN ('SCHEDULED', 'OCCUPIED') THEN
        SELECT max_capacity INTO v_capacity
        FROM Platform WHERE id_platform = NEW.id_platform;

        IF v_capacity IS NULL THEN
            SIGNAL SQLSTATE '45000'
                SET MESSAGE_TEXT = 'Platform does not exist';
        END IF;

        -- Occupancy can increase only at the start of a reservation.
        -- Check those instants within the new window, including its start.
        -- This avoids overcounting reservations that overlap the request
        -- but do not overlap each other.
        IF EXISTS (
            SELECT 1
            FROM Platform_Assignment pa
            WHERE pa.id_platform = NEW.id_platform
              AND pa.status IN ('SCHEDULED', 'OCCUPIED')
              AND pa.scheduled_start < NEW.scheduled_end
              AND pa.scheduled_end > NEW.scheduled_start
              AND (
                  SELECT COUNT(*)
                  FROM Platform_Assignment occupied
                  WHERE occupied.id_platform = NEW.id_platform
                    AND occupied.status IN ('SCHEDULED', 'OCCUPIED')
                    AND occupied.scheduled_start <=
                        GREATEST(pa.scheduled_start, NEW.scheduled_start)
                    AND occupied.scheduled_end >
                        GREATEST(pa.scheduled_start, NEW.scheduled_start)
              ) >= v_capacity
        ) THEN
            SIGNAL SQLSTATE '45000'
                SET MESSAGE_TEXT = 'Maximum simultaneous platform capacity exceeded';
        END IF;
    END IF;
END$$

-- 5. Validate luggage delivery and audit every status change.
CREATE TRIGGER trg_after_update_equipaje
AFTER UPDATE ON Luggage
FOR EACH ROW
BEGIN
    IF NEW.status = 'DELIVERED'
       AND (NEW.tag_validated <> TRUE OR NEW.delivered_at IS NULL) THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Luggage delivery requires a validated tag and delivery timestamp';
    END IF;

    IF NEW.status <> OLD.status THEN
        INSERT INTO Luggage_History (id_luggage, previous_status, new_status)
        VALUES (NEW.id_luggage, OLD.status, NEW.status);
    END IF;
END$$

DELIMITER ;
