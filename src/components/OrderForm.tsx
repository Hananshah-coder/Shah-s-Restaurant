import React, { useState } from 'react';
import { OrderData } from '../types';
import { Check, Edit2, Save } from 'lucide-react';
import { motion } from 'motion/react';

interface OrderFormProps {
  data: OrderData;
  onChange: (data: OrderData) => void;
  onConfirm: () => void;
  onSave?: () => void;
  isConfirmed: boolean;
}

export const OrderForm: React.FC<OrderFormProps> = ({ data, onChange, onConfirm, onSave, isConfirmed }) => {
  const [isEditing, setIsEditing] = useState(true);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    onChange({ ...data, [name]: value });
  };

  if (isConfirmed) {
    return (
      <motion.div 
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-6"
      >
        <div className="bg-green-50 border border-green-200 rounded-xl p-6 text-center">
          <div className="w-12 h-12 bg-green-500 rounded-full flex items-center justify-center mx-auto mb-4">
            <Check className="text-white" />
          </div>
          <h3 className="text-xl font-bold text-green-800 mb-2">Order Confirmed!</h3>
          <p className="text-green-600">Thank you for ordering from SHAH's RESTAURANT. Your order is being prepared.</p>
        </div>

        <div className="bg-white border border-gray-100 rounded-2xl shadow-lg p-6">
          <h4 className="font-bold text-gray-900 mb-4 border-b pb-2">Order Summary</h4>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between"><span className="text-gray-500">Name:</span> <span className="font-medium">{data.name}</span></div>
            <div className="flex justify-between"><span className="text-gray-500">Phone:</span> <span className="font-medium">{data.phone}</span></div>
            <div className="flex justify-between"><span className="text-gray-500">Address:</span> <span className="font-medium">{data.address}</span></div>
            <div className="flex justify-between"><span className="text-gray-500">Email:</span> <span className="font-medium">{data.email}</span></div>
            <div className="pt-2 border-t">
              <span className="text-gray-500 block mb-1">Items:</span>
              <p className="font-medium text-gray-800 whitespace-pre-wrap">{data.orderItems}</p>
            </div>
          </div>
        </div>
      </motion.div>
    );
  }

  if (!isEditing) {
    return (
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white border border-orange-100 rounded-2xl shadow-xl overflow-hidden"
      >
        <div className="bg-orange-500 p-4 text-white font-bold flex justify-between items-center">
          <span>Review Your Details</span>
          <button onClick={() => setIsEditing(true)} className="p-1 hover:bg-orange-600 rounded">
            <Edit2 size={18} />
          </button>
        </div>
        
        <div className="p-6 space-y-4">
          <div className="space-y-3 text-sm">
            <div className="flex justify-between border-b pb-2"><span className="text-gray-500">Name:</span> <span className="font-medium">{data.name || 'Not provided'}</span></div>
            <div className="flex justify-between border-b pb-2"><span className="text-gray-500">Phone:</span> <span className="font-medium">{data.phone || 'Not provided'}</span></div>
            <div className="flex justify-between border-b pb-2"><span className="text-gray-500">Address:</span> <span className="font-medium">{data.address || 'Not provided'}</span></div>
            <div className="flex justify-between border-b pb-2"><span className="text-gray-500">Email:</span> <span className="font-medium">{data.email || 'Not provided'}</span></div>
            <div className="pt-2">
              <span className="text-gray-500 block mb-1">Order Items:</span>
              <p className="font-medium text-gray-800 whitespace-pre-wrap">{data.orderItems || 'No items listed'}</p>
            </div>
          </div>

          <button
            onClick={onConfirm}
            className="w-full bg-green-600 hover:bg-green-700 text-white font-bold py-3 rounded-xl transition-colors mt-4"
          >
            Confirm Order
          </button>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div 
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="bg-white border border-orange-100 rounded-2xl shadow-xl overflow-hidden"
    >
      <div className="bg-orange-500 p-4 text-white font-bold flex justify-between items-center">
        <span>Order Details</span>
      </div>
      
      <div className="p-6 space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
          <input
            type="text"
            name="name"
            value={data.name}
            onChange={handleChange}
            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
            placeholder="Enter your name"
          />
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
          <input
            type="text"
            name="phone"
            value={data.phone}
            onChange={handleChange}
            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
            placeholder="Enter your phone number"
          />
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
          <textarea
            name="address"
            value={data.address}
            onChange={handleChange}
            rows={2}
            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
            placeholder="Enter your delivery address"
          />
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
          <p className="text-xs text-orange-600 mb-1 font-medium italic">Kindly type your email yourself to avoid any mistake.</p>
          <input
            type="email"
            name="email"
            value={data.email}
            onChange={handleChange}
            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
            placeholder="Enter your email"
          />
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Order Items</label>
          <textarea
            name="orderItems"
            value={data.orderItems}
            onChange={handleChange}
            rows={3}
            className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
            placeholder="Items you want to order"
          />
        </div>

        <button
          onClick={() => {
            setIsEditing(false);
            onSave?.();
          }}
          className="w-full bg-orange-500 hover:bg-orange-600 text-white font-bold py-3 rounded-xl transition-colors flex items-center justify-center gap-2"
        >
          <Save size={20} /> Save Details
        </button>
      </div>
    </motion.div>
  );
};
