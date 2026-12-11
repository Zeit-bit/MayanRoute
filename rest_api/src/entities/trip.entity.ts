import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

export const services = ['ECONOMIC', 'FIRST_CLASS', 'EXECUTIVE'] as const;

@Entity('Trip')
export class Trip {
  @PrimaryGeneratedColumn({ type: 'int' })
  id_trip!: number;

  @Column({ type: 'int' })
  id_route!: number;

  @Column({ type: 'enum', enum: [...services] })
  service!: typeof services[number];

  @Column({ type: 'datetime' })
  scheduled_departure!: Date;

  @Column({ type: 'datetime' })
  scheduled_arrival!: Date;

  @Column({
    type: 'enum',
    enum: ['SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'],
    default: 'SCHEDULED',
  })
  status!: 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
}
