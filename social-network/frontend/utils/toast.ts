import toast, { Toast, ToastOptions } from 'react-hot-toast';

// Keep track of active toast messages to prevent duplicates
const activeToasts = new Set<string>();

// Default toast options
const defaultOptions: ToastOptions = {
  duration: 5000,
};

/**
 * Show a success toast notification
 * @param message The message to display
 * @param options Additional toast options
 */
export const showSuccess = (message: string, options: ToastOptions = {}) => {
  if (activeToasts.has(message)) return;
  
  activeToasts.add(message);
  
  toast.success(message, {
    ...defaultOptions,
    ...options,
    id: message,
    onClose: () => {
      activeToasts.delete(message);
      options.onClose && options.onClose();
    },
  });
};

/**
 * Show an error toast notification
 * @param message The message to display
 * @param options Additional toast options
 */
export const showError = (message: string, options: ToastOptions = {}) => {
  if (activeToasts.has(message)) return;
  
  activeToasts.add(message);
  
  toast.error(message, {
    ...defaultOptions,
    ...options,
    id: message,
    onClose: () => {
      activeToasts.delete(message);
      options.onClose && options.onClose();
    },
  });
};

/**
 * Show an info toast notification
 * @param message The message to display
 * @param options Additional toast options
 */
export const showInfo = (message: string, options: ToastOptions = {}) => {
  if (activeToasts.has(message)) return;
  
  activeToasts.add(message);
  
  toast(message, {
    ...defaultOptions,
    ...options,
    id: message,
    onClose: () => {
      activeToasts.delete(message);
      options.onClose && options.onClose();
    },
  });
};

/**
 * Dismiss all active toast notifications
 */
export const dismissAll = () => {
  toast.dismiss();
  activeToasts.clear();
};

// Export the toast object for direct access if needed
export default toast;
