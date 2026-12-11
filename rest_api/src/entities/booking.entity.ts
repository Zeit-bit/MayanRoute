import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('Booking')
export class Booking {
  @PrimaryGeneratedColumn({ type: 'int' })
  id_booking!: number;

  @Column({ type: 'datetime', default: () => 'CURRENT_TIMESTAMP' })
  created_at!: Date;
}
