import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

export type LuggageStatus = 'DOCUMENTED' | 'IN_TRANSIT' | 'UNLOADED' | 'DELIVERED' | 'RETURN_PENDING';

@Entity('Luggage')
export class Luggage {
  @PrimaryGeneratedColumn({ type: 'int' })
  id_luggage!: number;

  @Column({ type: 'int' })
  id_ticket!: number;

  @Column({ type: 'varchar', length: 50, unique: true })
  tag_code!: string;

  @Column({ type: 'varchar', length: 255 })
  description!: string;

  @Column({ type: 'decimal', precision: 6, scale: 2 })
  weight_kg!: string;

  @Column({
    type: 'enum',
    enum: ['DOCUMENTED', 'IN_TRANSIT', 'UNLOADED', 'DELIVERED', 'RETURN_PENDING'],
    default: 'DOCUMENTED',
  })
  status!: LuggageStatus;

  @Column({ type: 'datetime', default: () => 'CURRENT_TIMESTAMP' })
  documented_at!: Date;

  @Column({ type: 'boolean', default: false })
  tag_validated!: boolean;

  @Column({ type: 'datetime', nullable: true })
  delivered_at!: Date | null;
}
