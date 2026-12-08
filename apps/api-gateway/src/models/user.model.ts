import mongoose, { Schema, type Document } from 'mongoose';

export interface UserDocument extends Document {
  name: string;
  email: string;
  phone?: string;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<UserDocument>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, required: false, trim: true },
  },
  {
    collection: 'users',
    timestamps: true,
  },
);

export const UserModel = mongoose.model<UserDocument>('User', userSchema);