CREATE TABLE `Terminal` (
    `id_terminal` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `name` VARCHAR(100) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `Segment` (
    `id_segment` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `id_terminal_src` INT NOT NULL,
    `id_terminal_dst` INT NOT NULL,
    `distance_km` DECIMAL(8,2) NOT NULL,
    `estimated_travel_minutes` INT NOT NULL,
    UNIQUE KEY (`id_terminal_src`, `id_terminal_dst`),
    CHECK (id_terminal_src <> id_terminal_dst),
    CHECK (distance_km > 0),
    CHECK (estimated_travel_minutes > 0),
    FOREIGN KEY (`id_terminal_src`) REFERENCES `Terminal` (`id_terminal`),
    FOREIGN KEY (`id_terminal_dst`) REFERENCES `Terminal` (`id_terminal`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `Route` (
    `id_route` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `name` VARCHAR(150) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `Route_Segment` (
    `id_route_segment` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `id_route` INT NOT NULL,
    `id_segment` INT NOT NULL,
    `segment_order` INT NOT NULL,
    `estimated_dwell_minutes` INT NOT NULL DEFAULT 0,
    UNIQUE KEY (`id_route`, `segment_order`),
    CHECK (segment_order >= 0),
    CHECK (estimated_dwell_minutes >= 0),
    FOREIGN KEY (`id_route`) REFERENCES `Route` (`id_route`),
    FOREIGN KEY (`id_segment`) REFERENCES `Segment` (`id_segment`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `Trip` (
    `id_trip` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `id_route` INT NOT NULL,
    `service` ENUM('ECONOMIC', 'FIRST_CLASS', 'EXECUTIVE') NOT NULL,
    `scheduled_departure` DATETIME NOT NULL,
    `scheduled_arrival` DATETIME NOT NULL,
    `status` ENUM('SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'SCHEDULED',
    CHECK (scheduled_arrival > scheduled_departure),
    FOREIGN KEY (`id_route`) REFERENCES `Route` (`id_route`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `Trip_Stop` (
    `id_trip_stop` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `id_trip` INT NOT NULL,
    `stop_order` INT NOT NULL,
    `scheduled_arrival` DATETIME NULL,
    `scheduled_departure` DATETIME NULL,
    `actual_arrival` DATETIME NULL,
    `actual_departure` DATETIME NULL,
    UNIQUE KEY (`id_trip`, `stop_order`),
    CHECK (stop_order >= 0),
    FOREIGN KEY (`id_trip`) REFERENCES `Trip` (`id_trip`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `Bus` (
    `id_bus` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `license_plate` VARCHAR(20) NOT NULL UNIQUE,
    `model` VARCHAR(100) NOT NULL,
    `service` ENUM('ECONOMIC', 'FIRST_CLASS', 'EXECUTIVE') NOT NULL,
    `capacity` INT NOT NULL,
    `required_license_type` VARCHAR(20) NOT NULL,
    `status` ENUM('OPERATIONAL', 'MAINTENANCE', 'OUT_OF_SERVICE') NOT NULL DEFAULT 'OPERATIONAL',
    CHECK (capacity > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `Trip_Bus` (
    `id_trip_bus` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `id_trip` INT NOT NULL,
    `id_bus` INT NOT NULL,
    `assigned_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `unassigned_at` DATETIME NULL,
    FOREIGN KEY (`id_trip`) REFERENCES `Trip` (`id_trip`),
    FOREIGN KEY (`id_bus`) REFERENCES `Bus` (`id_bus`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `Segment_Fare` (
    `id_segment_fare` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `id_segment` INT NOT NULL,
    `service` ENUM('ECONOMIC', 'FIRST_CLASS', 'EXECUTIVE') NOT NULL,
    `fare` DECIMAL(10,2) NOT NULL,
    UNIQUE KEY (`id_segment`, `service`),
    CHECK (fare >= 0),
    FOREIGN KEY (`id_segment`) REFERENCES `Segment` (`id_segment`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `Discount` (
    `id_discount` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `name` VARCHAR(50) NOT NULL UNIQUE,
    `type` ENUM('PASSENGER', 'PURCHASE') NOT NULL,
    `percentage` DECIMAL(5,2) NOT NULL,
    CHECK (percentage BETWEEN 0 AND 100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `Passenger` (
    `id_passenger` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `first_name` VARCHAR(100) NOT NULL,
    `last_name` VARCHAR(100) NOT NULL,
    `email` VARCHAR(254) NULL,
    `phone` VARCHAR(20) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `Passenger_Discount` (
    `id_passenger` INT NOT NULL,
    `id_discount` INT NOT NULL,
    PRIMARY KEY (`id_passenger`, `id_discount`),
    FOREIGN KEY (`id_passenger`) REFERENCES `Passenger` (`id_passenger`),
    FOREIGN KEY (`id_discount`) REFERENCES `Discount` (`id_discount`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `Booking` (
    `id_booking` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `Ticket` (
    `id_ticket` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `id_booking` INT NOT NULL,
    `id_passenger` INT NOT NULL,
    `id_trip` INT NOT NULL,
    `seat_number` INT NOT NULL,
    `origin_stop_order` INT NOT NULL,
    `destination_stop_order` INT NOT NULL,
    `base_fare` DECIMAL(10,2) NOT NULL,
    `id_discount` INT NULL,
    `applied_discount_percentage` DECIMAL(5,2) NOT NULL DEFAULT 0,
    `final_fare` DECIMAL(10,2) NOT NULL,
    `status` ENUM('ISSUED', 'CONFIRMED', 'CANCELLED') NOT NULL DEFAULT 'ISSUED',
    `issued_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `cancelled_at` DATETIME NULL,
    KEY (`id_trip`, `seat_number`),
    CHECK (seat_number > 0),
    CHECK (origin_stop_order >= 0 AND destination_stop_order > origin_stop_order),
    CHECK (base_fare >= 0 AND final_fare >= 0),
    CHECK (applied_discount_percentage BETWEEN 0 AND 100),
    FOREIGN KEY (`id_booking`) REFERENCES `Booking` (`id_booking`),
    FOREIGN KEY (`id_passenger`) REFERENCES `Passenger` (`id_passenger`),
    FOREIGN KEY (`id_trip`) REFERENCES `Trip` (`id_trip`),
    FOREIGN KEY (`id_discount`) REFERENCES `Discount` (`id_discount`),
    FOREIGN KEY (`id_trip`, `origin_stop_order`) REFERENCES `Trip_Stop` (`id_trip`, `stop_order`),
    FOREIGN KEY (`id_trip`, `destination_stop_order`) REFERENCES `Trip_Stop` (`id_trip`, `stop_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `Ticket_History` (
    `id_ticket_history` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `id_ticket` INT NOT NULL,
    `previous_id_trip` INT NOT NULL,
    `previous_seat_number` INT NOT NULL,
    `previous_origin_stop_order` INT NOT NULL,
    `previous_destination_stop_order` INT NOT NULL,
    `previous_base_fare` DECIMAL(10,2) NOT NULL,
    `previous_id_discount` INT NULL,
    `previous_discount_percentage` DECIMAL(5,2) NOT NULL,
    `previous_final_fare` DECIMAL(10,2) NOT NULL,
    `previous_status` ENUM('ISSUED', 'CONFIRMED', 'CANCELLED') NOT NULL,
    `changed_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (`id_ticket`) REFERENCES `Ticket` (`id_ticket`),
    FOREIGN KEY (`previous_id_trip`) REFERENCES `Trip` (`id_trip`),
    FOREIGN KEY (`previous_id_discount`) REFERENCES `Discount` (`id_discount`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `Ticket_Transaction` (
    `id_ticket_transaction` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `id_ticket` INT NOT NULL,
    `transaction_type` ENUM('PAYMENT', 'REFUND') NOT NULL,
    `amount` DECIMAL(10,2) NOT NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (amount > 0),
    FOREIGN KEY (`id_ticket`) REFERENCES `Ticket` (`id_ticket`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `Driver` (
    `id_driver` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `first_name` VARCHAR(100) NOT NULL,
    `last_name` VARCHAR(100) NOT NULL,
    `license_number` VARCHAR(50) NOT NULL UNIQUE,
    `license_type` VARCHAR(20) NOT NULL,
    `license_expiration` DATE NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `Trip_Driver` (
    `id_trip_driver` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `id_trip` INT NOT NULL,
    `id_driver` INT NOT NULL,
    `role` ENUM('PRIMARY', 'RELIEF') NOT NULL,
    `assigned_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `unassigned_at` DATETIME NULL,
    FOREIGN KEY (`id_trip`) REFERENCES `Trip` (`id_trip`),
    FOREIGN KEY (`id_driver`) REFERENCES `Driver` (`id_driver`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `Platform` (
    `id_platform` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `id_terminal` INT NOT NULL,
    `platform_number` INT NOT NULL,
    `operation_type` ENUM('BOARDING', 'ALIGHTING', 'INTERMEDIATE') NOT NULL,
    `max_capacity` INT NOT NULL,
    UNIQUE KEY (`id_terminal`, `platform_number`),
    CHECK (platform_number > 0),
    CHECK (max_capacity > 0),
    FOREIGN KEY (`id_terminal`) REFERENCES `Terminal` (`id_terminal`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `Platform_Assignment` (
    `id_platform_assignment` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `id_platform` INT NOT NULL,
    `id_trip_stop` INT NOT NULL,
    `scheduled_start` DATETIME NOT NULL,
    `scheduled_end` DATETIME NOT NULL,
    `actual_start` DATETIME NULL,
    `actual_end` DATETIME NULL,
    `status` ENUM('SCHEDULED', 'OCCUPIED', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'SCHEDULED',
    CHECK (scheduled_end > scheduled_start),
    FOREIGN KEY (`id_platform`) REFERENCES `Platform` (`id_platform`),
    FOREIGN KEY (`id_trip_stop`) REFERENCES `Trip_Stop` (`id_trip_stop`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `Luggage` (
    `id_luggage` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `id_ticket` INT NOT NULL,
    `tag_code` VARCHAR(50) NOT NULL UNIQUE,
    `description` VARCHAR(255) NOT NULL,
    `weight_kg` DECIMAL(6,2) NOT NULL,
    `status` ENUM('DOCUMENTED', 'IN_TRANSIT', 'UNLOADED', 'DELIVERED', 'RETURN_PENDING') NOT NULL DEFAULT 'DOCUMENTED',
    `documented_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `tag_validated` BOOLEAN NOT NULL DEFAULT false,
    `delivered_at` DATETIME NULL,
    CHECK (weight_kg > 0),
    FOREIGN KEY (`id_ticket`) REFERENCES `Ticket` (`id_ticket`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `Luggage_History` (
    `id_luggage_history` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `id_luggage` INT NOT NULL,
    `previous_status` ENUM('DOCUMENTED', 'IN_TRANSIT', 'UNLOADED', 'DELIVERED', 'RETURN_PENDING') NOT NULL,
    `new_status` ENUM('DOCUMENTED', 'IN_TRANSIT', 'UNLOADED', 'DELIVERED', 'RETURN_PENDING') NOT NULL,
    `changed_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (`id_luggage`) REFERENCES `Luggage` (`id_luggage`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
