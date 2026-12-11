import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('Trip_Bus')
export class TripBus {
  @PrimaryGeneratedColumn({ type: 'int' })
  id_trip_bus!: number;

  @Column({ type: 'int' })
  id_trip!: number;

  @Column({ type: 'int' })
  id_bus!: number;

  @Column({ type: 'datetime', default: () => 'CURRENT_TIMESTAMP' })
  assigned_at!: Date;

  @Column({ type: 'datetime', nullable: true })
  unassigned_at!: Date | null;
}
