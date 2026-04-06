export interface MenuItem {
  id: string;
  name: string;
  price: number;
  description: string;
  category: string;
}

export interface OrderData {
  name: string;
  phone: string;
  address: string;
  email: string;
  orderItems: string;
}

export interface Message {
  role: 'user' | 'model' | 'system';
  text: string;
  isForm?: boolean;
}
