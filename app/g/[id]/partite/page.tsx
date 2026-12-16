import { Header } from '@/components/ui';
import { MatchList } from '@/components/MatchList';
import { getGroupData } from '@/lib/group';
import { getT, pageTitle } from '@/lib/lang';

export const generateMetadata = pageTitle('Partite');

/** Solo le partite che contano in questa lega. La diretta la tiene aggiornata il layout. */
export default async function PartiteLega({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getT();
  const d = await getGroupData(id);
  return (
    <main>
      <div className="stuck"><Header title={t('Partite')} subtitle={d.competition.name} back={`/g/${id}`} /></div>
      <MatchList matches={d.matches} nameOf={d.competition.codes.length > 1 ? d.competition.nameOf : undefined} />
    </main>
  );
}
