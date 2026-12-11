import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('Ticket')
export class Ticket {
  @PrimaryGeneratedColumn({ type: 'int' })
  id_ticket!: number;

  @Column({ type: 'int' })
  id_booking!: number;

  @Column({ type: 'int' })
  id_passenger!: number;

  @Column({ type: 'int' })
  id_trip!: number;

  @Column({ type: 'int' })
  seat_number!: number;

  @Column({ type: 'int' })
  origin_stop_order!: number;

  @Column({ type: 'int' })
  destination_stop_order!: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  base_fare!: string;

  @Column({ type: 'int', nullable: true })
  id_discount!: number | null;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  applied_discount_percentage!: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  final_fare!: string;

  @Column({ type: 'enum', enum: ['ISSUED', 'CONFIRMED', 'CANCELLED'], default: 'ISSUED' })
  status!: 'ISSUED' | 'CONFIRMED' | 'CANCELLED';

  @Column({ type: 'datetime', default: () => 'CURRENT_TIMESTAMP' })
  issued_at!: Date;

  @Column({ type: 'datetime', nullable: true })
  cancelled_at!: Date | null;
}
