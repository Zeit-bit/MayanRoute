import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import type { Ticket } from './ticket.entity.js';

@Entity('Ticket_History')
export class TicketHistory {
  @PrimaryGeneratedColumn({ type: 'int' })
  id_ticket_history!: number;

  @Column({ type: 'int' })
  id_ticket!: number;

  @Column({ type: 'int' })
  previous_id_trip!: number;

  @Column({ type: 'int' })
  previous_seat_number!: number;

  @Column({ type: 'int' })
  previous_origin_stop_order!: number;

  @Column({ type: 'int' })
  previous_destination_stop_order!: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  previous_base_fare!: string;

  @Column({ type: 'int', nullable: true })
  previous_id_discount!: number | null;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  previous_discount_percentage!: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  previous_final_fare!: string;

  @Column({ type: 'enum', enum: ['ISSUED', 'CONFIRMED', 'CANCELLED'] })
  previous_status!: Ticket['status'];

  @Column({ type: 'datetime', default: () => 'CURRENT_TIMESTAMP' })
  changed_at!: Date;
}
