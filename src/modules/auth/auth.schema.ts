import { z } from 'zod';

export const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email không hợp lệ').max(255),
  name: z.string().trim().min(2, 'Tên phải có ít nhất 2 ký tự').max(80),
  password: z
    .string()
    .min(8, 'Mật khẩu phải có ít nhất 8 ký tự')
    .max(128)
    .regex(/[A-Z]/, 'Mật khẩu cần ít nhất 1 chữ hoa')
    .regex(/[a-z]/, 'Mật khẩu cần ít nhất 1 chữ thường')
    .regex(/[0-9]/, 'Mật khẩu cần ít nhất 1 chữ số'),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email không hợp lệ'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu').max(128),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2, 'Tên phải có ít nhất 2 ký tự').max(80),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Vui lòng nhập mật khẩu hiện tại').max(128),
  newPassword: z
    .string()
    .min(8, 'Mật khẩu mới phải có ít nhất 8 ký tự')
    .max(128)
    .regex(/[A-Z]/, 'Mật khẩu mới cần ít nhất 1 chữ hoa')
    .regex(/[a-z]/, 'Mật khẩu mới cần ít nhất 1 chữ thường')
    .regex(/[0-9]/, 'Mật khẩu mới cần ít nhất 1 chữ số'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email không hợp lệ').max(255),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(20, 'Mã khôi phục không hợp lệ').max(256),
  newPassword: z
    .string()
    .min(8, 'Mật khẩu mới phải có ít nhất 8 ký tự')
    .max(128)
    .regex(/[A-Z]/, 'Mật khẩu mới cần ít nhất 1 chữ hoa')
    .regex(/[a-z]/, 'Mật khẩu mới cần ít nhất 1 chữ thường')
    .regex(/[0-9]/, 'Mật khẩu mới cần ít nhất 1 chữ số'),
});
