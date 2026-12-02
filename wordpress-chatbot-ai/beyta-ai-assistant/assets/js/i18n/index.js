import { config } from '../config.js';
import en from './en.js';

export const t = Object.freeze({ ...en, ...config.strings });
