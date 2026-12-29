import { AuthAttempt } from '../auth/entities/auth-attempt.entity';
import { EmailCode } from '../auth/entities/email-code.entity';
import { GardenPlant } from '../garden/entities/garden-plant.entity';
import { Watering } from '../garden/entities/watering.entity';
import { Correction } from '../identification/entities/correction.entity';
import { AiUsage } from '../identification/entities/ai-usage.entity';
import { Diagnosis } from '../identification/entities/diagnosis.entity';
import { Identification } from '../identification/entities/identification.entity';
import { Photo } from '../identification/entities/photo.entity';
import { User } from '../users/entities/user.entity';
import { InitialSchema1798364988494 } from './migrations/1798364988494-InitialSchema';
import { AuthAttempts1798365703059 } from './migrations/1798365703059-AuthAttempts';
import { EmailVerification1798446171185 } from './migrations/1798446171185-EmailVerification';
import { AiUsage1798532236179 } from './migrations/1798532236179-AiUsage';
import { DropDeletedAccountUsage1798532610152 } from './migrations/1798532610152-DropDeletedAccountUsage';

// las tablas y las migraciones, escritas una por una: buscarlas por nombre de archivo falla
// si el hosting empaqueta el código. database-options.spec.ts avisa si falta alguna.
export const ENTITIES = [
  AiUsage,
  AuthAttempt,
  Correction,
  Diagnosis,
  EmailCode,
  GardenPlant,
  Identification,
  Photo,
  User,
  Watering,
];

export const MIGRATIONS = [
  InitialSchema1798364988494,
  AuthAttempts1798365703059,
  EmailVerification1798446171185,
  AiUsage1798532236179,
  DropDeletedAccountUsage1798532610152,
];
