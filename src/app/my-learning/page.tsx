import { Suspense } from 'react';
import { Navbar } from '@/components/layout/Navbar';
import { LearningQueue } from '@/components/learning/LearningQueue';
export const metadata={title:'My Learning | Breakpoint',description:'Your articles and videos, saved across devices.',robots:{index:false,follow:false}};
export default function MyLearningPage() {
  return <div className="min-h-screen bg-[#1c2128] text-[#adbac7]"><Navbar/><main className="max-w-5xl mx-auto px-4 py-10"><Suspense fallback={<p>Loading your learning list…</p>}><LearningQueue/></Suspense></main></div>;
}
