export type WorkshopStatus = 'scheduled' | 'cancelled';

export interface Workshop {
  id: string;
  name: string;
  description: string;
  category: string;
  location: string;
  startAt: string;
  endAt: string;
  status: WorkshopStatus;
  capacity: number;
  registeredCount: number;
  brochureKey?: string;
  brochureUrl?: string;
  reminderSentAt?: string;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
}

export interface WorkshopDynamoItem extends Omit<Workshop, 'brochureUrl'> {
  PK: string;
  SK: string;
  GSI1PK: string;
  GSI1SK: string;
  GSI2PK: string;
  GSI2SK: string;
  entityType: 'WORKSHOP';
}

export interface RegistrationDynamoItem {
  PK: string;
  SK: string;
  entityType: 'REGISTRATION';
  workshopId: string;
  userId: string;
  userEmail: string;
  userName?: string;
  registeredAt: string;
}

export interface UserRegistrationMirrorItem {
  PK: string;
  SK: string;
  entityType: 'USER_REGISTRATION';
  workshopId: string;
  workshopName: string;
  category: string;
  location: string;
  startAt: string;
  endAt: string;
  registeredAt: string;
}

export interface UserMetaItem {
  PK: string;
  SK: string;
  entityType: 'USER';
  userId: string;
  email: string;
  role: 'student' | 'admin';
  updatedAt: string;
}

export const Keys = {
  workshopPk: (id: string) => `WORKSHOP#${id}`,
  workshopMetaSk: () => 'META',
  registrationSk: (userId: string) => `REG#USER#${userId}`,
  userPk: (userId: string) => `USER#${userId}`,
  userMetaSk: () => 'META',
  userRegistrationSk: (workshopId: string) => `REG#WORKSHOP#${workshopId}`,
  gsi1AllWorkshopsPk: () => 'WORKSHOP#ALL',
  gsi2CategoryPk: (category: string) => `CATEGORY#${category.trim().toUpperCase()}`,
};

export function toPublicWorkshop(item: WorkshopDynamoItem, brochureUrl?: string): Workshop {
  return {
    id: item.id,
    name: item.name,
    description: item.description,
    category: item.category,
    location: item.location,
    startAt: item.startAt,
    endAt: item.endAt,
    status: item.status,
    capacity: item.capacity,
    registeredCount: item.registeredCount ?? 0,
    brochureKey: item.brochureKey,
    brochureUrl,
    reminderSentAt: item.reminderSentAt,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    createdBy: item.createdBy,
  };
}
