import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { storage } from './firebase';

export async function uploadResumeToStorage(userId: string, file: File): Promise<string> {
  const storageRef = ref(storage, `resumes/${userId}/latest_resume`);
  await uploadBytes(storageRef, file);
  return getDownloadURL(storageRef);
}
