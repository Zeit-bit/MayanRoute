START TRANSACTION;

INSERT INTO Terminal (id_terminal, name) VALUES
    (1, 'Merida'),
    (2, 'Valladolid'),
    (3, 'Cancun'),
    (4, 'Playa del Carmen');

-- Both travel directions are independent physical segments.
INSERT INTO Segment (id_segment, id_terminal_src, id_terminal_dst, distance_km, estimated_travel_minutes) VALUES
    (1, 1, 2, 160.00, 120),
    (2, 2, 3, 155.00, 110),
    (3, 3, 4,  68.00, 60),
    (4, 4, 3,  68.00, 60),
    (5, 3, 2, 155.00, 110),
    (6, 2, 1, 160.00, 120);

INSERT INTO Route (id_route, name) VALUES
    (1, 'Merida - Playa del Carmen'),
    (2, 'Playa del Carmen - Merida'),
    (3, 'Merida - Cancun'),
    (4, 'Cancun - Merida');

INSERT INTO Route_Segment (id_route, id_segment, segment_order, estimated_dwell_minutes) VALUES
    (1, 1, 0, 20), (1, 2, 1, 15), (1, 3, 2, 10),
    (2, 4, 0, 20), (2, 5, 1, 15), (2, 6, 2, 10),
    (3, 1, 0, 20), (3, 2, 1, 10),
    (4, 5, 0, 20), (4, 6, 1, 10);

INSERT INTO Segment_Fare (id_segment, service, fare) VALUES
    (1, 'ECONOMIC', 150), (1, 'FIRST_CLASS', 200), (1, 'EXECUTIVE', 250),
    (2, 'ECONOMIC', 100), (2, 'FIRST_CLASS', 150), (2, 'EXECUTIVE', 200),
    (3, 'ECONOMIC',  80), (3, 'FIRST_CLASS', 120), (3, 'EXECUTIVE', 160),
    (4, 'ECONOMIC',  80), (4, 'FIRST_CLASS', 120), (4, 'EXECUTIVE', 160),
    (5, 'ECONOMIC', 100), (5, 'FIRST_CLASS', 150), (5, 'EXECUTIVE', 200),
    (6, 'ECONOMIC', 150), (6, 'FIRST_CLASS', 200), (6, 'EXECUTIVE', 250);

INSERT INTO Bus (id_bus, license_plate, model, service, capacity, required_license_type, status) VALUES
    (1, 'RM-001', 'Mercedes-Benz', 'ECONOMIC', 40, 'A', 'OPERATIONAL'),
    (2, 'RM-002', 'Mercedes-Benz', 'ECONOMIC', 40, 'A', 'OPERATIONAL'),
    (3, 'RM-003', 'Volvo', 'FIRST_CLASS', 32, 'A', 'OPERATIONAL'),
    (4, 'RM-004', 'Volvo', 'FIRST_CLASS', 32, 'A', 'OPERATIONAL'),
    (5, 'RM-005', 'Scania', 'EXECUTIVE', 24, 'A', 'OPERATIONAL'),
    (6, 'RM-006', 'Scania', 'EXECUTIVE', 24, 'A', 'OPERATIONAL'),
    (7, 'RM-007', 'Mercedes-Benz', 'ECONOMIC', 40, 'A', 'MAINTENANCE');

INSERT INTO Driver (id_driver, first_name, last_name, license_number, license_type, license_expiration) VALUES
    (1, 'Carlos', 'Mendez', 'RM-LIC-001', 'A', DATE_ADD(CURDATE(), INTERVAL 10 YEAR)),
    (2, 'Roberto', 'Garcia', 'RM-LIC-002', 'A', DATE_ADD(CURDATE(), INTERVAL 10 YEAR)),
    (3, 'Miguel', 'Lopez', 'RM-LIC-003', 'A', DATE_SUB(CURDATE(), INTERVAL 1 DAY)),
    (4, 'Ana', 'Torres', 'RM-LIC-004', 'A', DATE_ADD(CURDATE(), INTERVAL 10 YEAR)),
    (5, 'Elena', 'Ruiz', 'RM-LIC-005', 'A', DATE_ADD(CURDATE(), INTERVAL 10 YEAR));

-- Every terminal offers all three operation types.
INSERT INTO Platform (id_platform, id_terminal, platform_number, operation_type, max_capacity) VALUES
    (1, 1, 1, 'BOARDING', 2), (2, 1, 2, 'ALIGHTING', 1), (3, 1, 3, 'INTERMEDIATE', 1),
    (4, 2, 1, 'BOARDING', 1), (5, 2, 2, 'ALIGHTING', 1), (6, 2, 3, 'INTERMEDIATE', 2),
    (7, 3, 1, 'BOARDING', 2), (8, 3, 2, 'ALIGHTING', 1), (9, 3, 3, 'INTERMEDIATE', 2),
    (10, 4, 1, 'BOARDING', 1), (11, 4, 2, 'ALIGHTING', 1), (12, 4, 3, 'INTERMEDIATE', 1);

INSERT INTO Discount (id_discount, name, type, percentage) VALUES
    (1, 'Student', 'PASSENGER', 50.00),
    (2, 'INAPAM', 'PASSENGER', 50.00),
    (3, 'Minor', 'PASSENGER', 25.00),
    (4, 'Round Trip', 'PURCHASE', 10.00);

-- Optional test passengers for each passenger discount and a regular fare.
INSERT INTO Passenger (id_passenger, first_name, last_name, email) VALUES
    (1, 'Juan', 'Garcia', 'juan@example.test'),
    (2, 'Maria', 'Lopez', 'maria@example.test'),
    (3, 'Pedro', 'Sanchez', 'pedro@example.test'),
    (4, 'Lucia', 'Hernandez', 'lucia@example.test');

INSERT INTO Passenger_Discount (id_passenger, id_discount) VALUES
    (1, 1), (1, 3), (2, 2), (4, 3);

COMMIT;
