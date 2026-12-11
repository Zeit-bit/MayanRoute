import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

export type DriverRole = 'PRIMARY' | 'RELIEF';

@Entity('Trip_Driver')
export class TripDriver {
  @PrimaryGeneratedColumn({ type: 'int' })
  id_trip_driver!: number;

  @Column({ type: 'int' })
  id_trip!: number;

  @Column({ type: 'int' })
  id_driver!: number;

  @Column({ type: 'enum', enum: ['PRIMARY', 'RELIEF'] })
  role!: DriverRole;

  @Column({ type: 'datetime', default: () => 'CURRENT_TIMESTAMP' })
  assigned_at!: Date;

  @Column({ type: 'datetime', nullable: true })
  unassigned_at!: Date | null;
}
