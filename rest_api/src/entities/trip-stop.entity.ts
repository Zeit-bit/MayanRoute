import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('Trip_Stop')
export class TripStop {
  @PrimaryGeneratedColumn({ type: 'int' })
  id_trip_stop!: number;

  @Column({ type: 'int' })
  id_trip!: number;

  @Column({ type: 'int' })
  stop_order!: number;

  @Column({ type: 'datetime', nullable: true })
  scheduled_arrival!: Date | null;

  @Column({ type: 'datetime', nullable: true })
  scheduled_departure!: Date | null;

  @Column({ type: 'datetime', nullable: true })
  actual_arrival!: Date | null;

  @Column({ type: 'datetime', nullable: true })
  actual_departure!: Date | null;
}
