/**
 * NEMSEC EduOS — Step 1: Academic Session v1.9.3
 * Copyright © NEMSEC. All Rights Reserved.
 */
import { useApp } from '../store/AppStore';
import { Card, Input, Select, SectionTitle, Button } from '../components/UI';

export default function Step1Session({ onNext }) {
  const { state, updateNested } = useApp();

  // Safe fallback — session field may be undefined on first load
  const session = state.session || { school: '', academicSession: '', term: '' };

  const set = (f, v) => updateNested('session', f, v);
  const valid = session.school?.trim() && session.academicSession?.trim() && session.term;

  return (
    <div>
      <SectionTitle sub="Start by identifying the school and academic period for this timetable.">
        Academic Session
      </SectionTitle>
      <Card className="p-6 max-w-lg">
        <div className="flex flex-col gap-5">
          <Input
            label="School Name"
            placeholder="e.g. Cornerstone Science Academy"
            value={session.school || ''}
            onChange={e => set('school', e.target.value)}
          />
          <Input
            label="Academic Session"
            placeholder="e.g. 2025/2026"
            value={session.academicSession || ''}
            onChange={e => set('academicSession', e.target.value)}
          />
          <Select
            label="Term"
            value={session.term || ''}
            onChange={e => set('term', e.target.value)}
          >
            <option value="">Select term</option>
            <option>First Term</option>
            <option>Second Term</option>
            <option>Third Term</option>
          </Select>
        </div>
      </Card>
      <div className="mt-6">
        <Button
          onClick={onNext}
          disabled={!valid}
          className={!valid ? 'opacity-40 cursor-not-allowed' : ''}
        >
          Continue →
        </Button>
      </div>
    </div>
  );
}
