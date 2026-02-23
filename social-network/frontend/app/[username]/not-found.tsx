import { redirect } from 'next/navigation';

export default function NotFound() {
  // Redirect to the global 404 page
  redirect('/404');
}
