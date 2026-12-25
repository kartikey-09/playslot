import { z } from 'zod';
import { email, field, hasLength, phone, text } from '../common/validation.js';

export const loginBody = z.object({
  email: email(),
  password: field([[hasLength(1, 128), 'Enter your password.']]),
});

export const guestBody = z.object({ name: text(2, 80), email: email(), phone: phone() });

export const registerBody = z.object({
  password: field([[hasLength(8, 128), 'Use 8 to 128 characters.']]),
  ...guestBody.shape,
});
