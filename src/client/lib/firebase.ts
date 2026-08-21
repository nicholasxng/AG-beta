import { getStorage } from 'firebase/storage';
import { app } from './auth';

export const storage = getStorage(app);
