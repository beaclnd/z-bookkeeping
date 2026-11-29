export type TxType = 'expense' | 'income';

export interface User {
  id: number;
  username: string;
  nickname: string;
  color: string;
  role: 'owner' | 'member';
}

export interface Member {
  id: number;
  nickname: string;
  color: string;
  role: 'owner' | 'member';
}

export interface Family {
  id: number;
  name: string;
  inviteCode: string;
  monthlyBudget: number;
}

export interface Session {
  user: User;
  family: Family;
  members: Member[];
}

export interface Category {
  id: number;
  type: TxType;
  name: string;
  icon: string;
  color: string;
}

export interface Transaction {
  id: number;
  type: TxType;
  amount: number;
  note: string;
  date: string;
  userId: number;
  categoryId: number;
  categoryName: string;
  categoryIcon: string;
  categoryColor: string;
}

export interface Stats {
  month: string;
  expense: number;
  income: number;
  byCategory: { id: number; name: string; icon: string; color: string; total: number; count: number }[];
  daily: { date: string; total: number }[];
  byMember: { userId: number; total: number }[];
  trend: { month: string; type: TxType; total: number }[];
}
