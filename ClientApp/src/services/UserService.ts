import { getApiUrl } from '../shared/apiUtils';

export enum Role {
  trainee = 0,
  trainer = 1,
}

export interface User {
  fullName: string;
  labRole: Role;
  id: string;
  username: string;
}

export class UserService {
  static async getCurrentUser(): Promise<User> {
    try {
      const response = await fetch(getApiUrl('/api/user/current'));
      if (!response.ok) {
        throw new Error('Failed to fetch user information');
      }
      return await response.json();
    } catch (error) {
      console.error('Error fetching current user:', error);
      throw error;
    }
  }
}
