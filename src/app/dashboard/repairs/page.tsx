import { Repairs } from '@/components/repairs';
export default async function Page({ searchParams }: { searchParams: Promise<{ catalogue?: string }> }) { return <Repairs catalogue={(await searchParams).catalogue} />; }
