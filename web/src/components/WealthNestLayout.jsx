import { Outlet } from 'react-router-dom';
import WealthNestSidebar from './WealthNestSidebar.jsx';

export default function WealthNestLayout() {
  return (
    <div className="min-h-screen bg-page flex flex-col min-[900px]:flex-row">
      <WealthNestSidebar />
      <main className="flex-1 min-w-0 p-5 min-[900px]:p-8">
        <Outlet />
      </main>
    </div>
  );
}
