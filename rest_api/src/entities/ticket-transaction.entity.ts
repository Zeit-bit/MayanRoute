import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('Ticket_Transaction')
export class TicketTransaction {
  @PrimaryGeneratedColumn({ type: 'int' })
  id_ticket_transaction!: number;

  @Column({ type: 'int' })
  id_ticket!: number;

  @Column({ type: 'enum', enum: ['PAYMENT', 'REFUND'] })
  transaction_type!: 'PAYMENT' | 'REFUND';

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  amount!: string;

  @Column({ type: 'datetime', default: () => 'CURRENT_TIMESTAMP' })
  created_at!: Date;
}
