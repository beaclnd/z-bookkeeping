export const MEMBER_COLORS = ['#8b5cf6', '#ec4899', '#06b6d4', '#f59e0b', '#10b981', '#6366f1', '#ef4444', '#14b8a6'];

type Cat = { type: 'expense' | 'income'; name: string; icon: string; color: string };

export const DEFAULT_CATEGORIES: Cat[] = [
  // 支出（30 个：日常高频优先，6 行 × 5 列）
  { type: 'expense', name: '餐饮', icon: '🍜', color: '#f97316' },
  { type: 'expense', name: '买菜', icon: '🥬', color: '#22c55e' },
  { type: 'expense', name: '水果', icon: '🍓', color: '#f43f5e' },
  { type: 'expense', name: '饮品', icon: '🧋', color: '#fb923c' },
  { type: 'expense', name: '日用', icon: '🧴', color: '#14b8a6' },

  { type: 'expense', name: '购物', icon: '🛍️', color: '#ec4899' },
  { type: 'expense', name: '服饰', icon: '👗', color: '#e11d48' },
  { type: 'expense', name: '美容', icon: '💄', color: '#f472b6' },
  { type: 'expense', name: '交通', icon: '🚇', color: '#3b82f6' },
  { type: 'expense', name: '汽车', icon: '🚗', color: '#2563eb' },

  { type: 'expense', name: '住房', icon: '🏠', color: '#8b5cf6' },
  { type: 'expense', name: '水电', icon: '💡', color: '#eab308' },
  { type: 'expense', name: '居家', icon: '🛋️', color: '#a855f7' },
  { type: 'expense', name: '通讯', icon: '📱', color: '#06b6d4' },
  { type: 'expense', name: '数码', icon: '💻', color: '#0284c7' },

  { type: 'expense', name: '娱乐', icon: '🎮', color: '#9333ea' },
  { type: 'expense', name: '运动', icon: '🏃', color: '#10b981' },
  { type: 'expense', name: '旅行', icon: '✈️', color: '#0ea5e9' },
  { type: 'expense', name: '医疗', icon: '💊', color: '#ef4444' },
  { type: 'expense', name: '教育', icon: '📚', color: '#6366f1' },

  { type: 'expense', name: '育儿', icon: '👶', color: '#f59e0b' },
  { type: 'expense', name: '长辈', icon: '💐', color: '#fb7185' },
  { type: 'expense', name: '宠物', icon: '🐱', color: '#d97706' },
  { type: 'expense', name: '人情', icon: '🎁', color: '#d946ef' },
  { type: 'expense', name: '保险', icon: '🛡️', color: '#0d9488' },

  { type: 'expense', name: '订阅', icon: '🎬', color: '#7c3aed' },
  { type: 'expense', name: '社交', icon: '🍻', color: '#ea580c' },
  { type: 'expense', name: '办公', icon: '💼', color: '#475569' },
  { type: 'expense', name: '维修', icon: '🔧', color: '#64748b' },
  { type: 'expense', name: '其他', icon: '📦', color: '#94a3b8' },

  // 收入（10 个：2 行 × 5 列）
  { type: 'income', name: '工资', icon: '💰', color: '#10b981' },
  { type: 'income', name: '奖金', icon: '🏆', color: '#f59e0b' },
  { type: 'income', name: '理财', icon: '📈', color: '#06b6d4' },
  { type: 'income', name: '兼职', icon: '💼', color: '#8b5cf6' },
  { type: 'income', name: '红包', icon: '🧧', color: '#ef4444' },

  { type: 'income', name: '报销', icon: '🧾', color: '#3b82f6' },
  { type: 'income', name: '退款', icon: '💸', color: '#14b8a6' },
  { type: 'income', name: '租金', icon: '🔑', color: '#a855f7' },
  { type: 'income', name: '二手', icon: '♻️', color: '#22c55e' },
  { type: 'income', name: '其他', icon: '💵', color: '#64748b' },
];
