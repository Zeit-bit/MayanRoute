import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('Platform_Assignment')
export class PlatformAssignment {
  @PrimaryGeneratedColumn({ type: 'int' })
  id_platform_assignment!: number;

  @Column({ type: 'int' })
  id_platform!: number;

  @Column({ type: 'int' })
  id_trip_stop!: number;

  @Column({ type: 'datetime' })
  scheduled_start!: Date;

  @Column({ type: 'datetime' })
  scheduled_end!: Date;

  @Column({ type: 'datetime', nullable: true })
  actual_start!: Date | null;

  @Column({ type: 'datetime', nullable: true })
  actual_end!: Date | null;

  @Column({
    type: 'enum',
    enum: ['SCHEDULED', 'OCCUPIED', 'COMPLETED', 'CANCELLED'],
    default: 'SCHEDULED',
  })
  status!: 'SCHEDULED' | 'OCCUPIED' | 'COMPLETED' | 'CANCELLED';
}
