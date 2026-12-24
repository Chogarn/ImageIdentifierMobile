import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  JoinColumn,
  ManyToOne,
} from 'typeorm';
import { GardenPlant } from './garden-plant.entity';

// un riego de una planta del jardín (historial). Si la planta sale del jardín, se borran.
@Entity('waterings')
export class Watering {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => GardenPlant, (plant) => plant.waterings, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'gardenPlantId' })
  gardenPlant!: GardenPlant;

  @Index()
  @Column()
  gardenPlantId!: string;

  @Column({ type: 'timestamptz' })
  wateredAt!: Date;
}
