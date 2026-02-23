declare module '@nextui-org/react' {
  import * as React from 'react';

  // Card components
  export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
    isHoverable?: boolean;
    isPressable?: boolean;
    isBlurred?: boolean;
    isFooterBlurred?: boolean;
    disableRipple?: boolean;
    disableAnimation?: boolean;
    shadow?: 'none' | 'sm' | 'md' | 'lg';
    radius?: 'none' | 'sm' | 'md' | 'lg' | 'full';
    fullWidth?: boolean;
  }

  export const Card: React.FC<CardProps> & {
    Body: React.FC<React.HTMLAttributes<HTMLDivElement>>;
    Header: React.FC<React.HTMLAttributes<HTMLDivElement>>;
    Footer: React.FC<React.HTMLAttributes<HTMLDivElement>>;
  };

  export const CardBody: React.FC<React.HTMLAttributes<HTMLDivElement>>;
  export const CardHeader: React.FC<React.HTMLAttributes<HTMLDivElement>>;
  export const CardFooter: React.FC<React.HTMLAttributes<HTMLDivElement>>;

  // Button component
  export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    color?: 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'danger';
    variant?: 'solid' | 'bordered' | 'light' | 'flat' | 'faded' | 'shadow' | 'ghost';
    size?: 'sm' | 'md' | 'lg';
    radius?: 'none' | 'sm' | 'md' | 'lg' | 'full';
    isLoading?: boolean;
    isDisabled?: boolean;
    disableRipple?: boolean;
    disableShadow?: boolean;
    fullWidth?: boolean;
    isIconOnly?: boolean;
    startContent?: React.ReactNode;
    endContent?: React.ReactNode;
    onPress?: (e: React.MouseEvent<HTMLButtonElement>) => void; // For compatibility
  }

  export const Button: React.FC<ButtonProps>;

  // Spinner component
  export interface SpinnerProps extends React.HTMLAttributes<HTMLDivElement> {
    size?: 'sm' | 'md' | 'lg';
    color?: 'current' | 'white' | 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'danger';
    labelColor?: 'current' | 'white' | 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'danger';
    label?: string;
    labelPosition?: 'top' | 'bottom' | 'left' | 'right';
  }

  export const Spinner: React.FC<SpinnerProps>;

  // Input component
  export interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
    label?: string;
    placeholder?: string;
    size?: 'sm' | 'md' | 'lg';
    variant?: 'flat' | 'bordered' | 'underlined' | 'faded';
    color?: 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'danger';
    labelPlacement?: 'inside' | 'outside' | 'outside-left';
    startContent?: React.ReactNode;
    endContent?: React.ReactNode;
    isInvalid?: boolean;
    errorMessage?: string;
    isDisabled?: boolean;
    isReadOnly?: boolean;
    fullWidth?: boolean;
  }

  export const Input: React.FC<InputProps>;

  // Avatar component
  export interface AvatarProps extends React.HTMLAttributes<HTMLDivElement> {
    src?: string;
    name?: string;
    alt?: string;
    size?: 'sm' | 'md' | 'lg';
    color?: 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'danger';
    radius?: 'none' | 'sm' | 'md' | 'lg' | 'full';
    isBordered?: boolean;
    isDisabled?: boolean;
    showFallback?: boolean;
  }

  export const Avatar: React.FC<AvatarProps>;

  // Modal components
  export interface ModalProps extends React.HTMLAttributes<HTMLDivElement> {
    isOpen?: boolean;
    onOpenChange?: (isOpen: boolean) => void;
    onClose?: () => void;
    placement?: 'center' | 'top' | 'bottom' | 'auto';
    size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'full';
    scrollBehavior?: 'normal' | 'inside' | 'outside';
    backdrop?: 'blur' | 'opaque' | 'transparent';
    isDismissable?: boolean;
    hideCloseButton?: boolean;
  }

  export const Modal: React.FC<ModalProps>;
  export const ModalContent: React.FC<React.HTMLAttributes<HTMLDivElement>>;
  export const ModalHeader: React.FC<React.HTMLAttributes<HTMLDivElement>>;
  export const ModalBody: React.FC<React.HTMLAttributes<HTMLDivElement>>;
  export const ModalFooter: React.FC<React.HTMLAttributes<HTMLDivElement>>;

  // Dropdown components
  export interface DropdownProps extends React.HTMLAttributes<HTMLDivElement> {
    isOpen?: boolean;
    onOpenChange?: (isOpen: boolean) => void;
    placement?: 'top' | 'bottom' | 'right' | 'left' | 'top-start' | 'top-end' | 'bottom-start' | 'bottom-end' | 'left-start' | 'left-end' | 'right-start' | 'right-end';
    offset?: number;
    showArrow?: boolean;
    disableAnimation?: boolean;
  }

  export const Dropdown: React.FC<DropdownProps>;
  export const DropdownTrigger: React.FC<React.HTMLAttributes<HTMLDivElement>>;
  export const DropdownMenu: React.FC<React.HTMLAttributes<HTMLDivElement>>;
  export interface DropdownItemProps extends React.HTMLAttributes<HTMLLIElement> {
    key?: string | number;
    color?: 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'danger';
    variant?: 'solid' | 'bordered' | 'light' | 'flat' | 'faded' | 'shadow';
    isDisabled?: boolean;
    isReadOnly?: boolean;
    isSelected?: boolean;
    startContent?: React.ReactNode;
    endContent?: React.ReactNode;
    shortcut?: string;
    description?: string;
    onPress?: (e: React.MouseEvent<HTMLLIElement>) => void;
  }
  export const DropdownItem: React.FC<DropdownItemProps>;

  // Badge component
  export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
    content?: React.ReactNode;
    color?: 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'danger';
    variant?: 'solid' | 'bordered' | 'light' | 'flat' | 'faded' | 'shadow';
    size?: 'sm' | 'md' | 'lg';
    placement?: 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';
    isInvisible?: boolean;
    isDot?: boolean;
    showOutline?: boolean;
    disableAnimation?: boolean;
  }

  export const Badge: React.FC<BadgeProps>;

  // Provider component
  export interface NextUIProviderProps {
    children: React.ReactNode;
    theme?: any;
  }

  export const NextUIProvider: React.FC<NextUIProviderProps>;

  // NextUI theme configuration
  export const nextui: (config: any) => any;
}
