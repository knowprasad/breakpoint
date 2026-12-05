import Link from 'next/link';
export function LearningLink({itemId}:{itemId:string}) {
  return <Link href={`/my-learning?item=${itemId}`} className="inline-flex rounded-md border border-[#444c56] px-3 py-2 text-sm text-[#539bf5] hover:border-[#539bf5]">Mark read / watched, save for later, or skip →</Link>;
}
