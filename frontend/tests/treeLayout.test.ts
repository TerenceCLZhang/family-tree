import {
  LEVEL_GAP,
  NODE_HEIGHT,
  NODE_WIDTH,
  SPOUSE_GAP,
  buildTreeLayout
} from '../src/utils/treeLayout';
import { makePerson } from './fixtures';

test('places a couple side by side with their child on the next generation', () => {
  const parent = makePerson({
    id: 'p',
    displayName: 'Parent A',
    dateOfBirth: '1950-01-01',
    spouseIds: ['s'],
    childrenIds: ['c']
  });
  const spouse = makePerson({
    id: 's',
    displayName: 'Parent B',
    dateOfBirth: '1951-01-01',
    spouseIds: ['p'],
    childrenIds: ['c']
  });
  const child = makePerson({
    id: 'c',
    displayName: 'Child',
    dateOfBirth: '1975-01-01',
    parentIds: ['p', 's']
  });

  const layout = buildTreeLayout([parent, spouse, child]);
  expect(layout.nodes).toHaveLength(3);
  expect(layout.spouseLinks).toEqual([{ a: 'p', b: 's' }]);
  expect(layout.childGroups).toEqual([{ parentIds: ['p', 's'], childIds: ['c'] }]);

  const byId = new Map(layout.nodes.map((node) => [node.id, node]));
  expect(byId.get('p')?.depth).toBe(0);
  expect(byId.get('s')?.depth).toBe(0);
  expect(byId.get('c')?.depth).toBe(1);
  expect(byId.get('s')!.x - byId.get('p')!.x).toBeGreaterThanOrEqual(NODE_WIDTH + SPOUSE_GAP);
  expect(byId.get('c')!.y - byId.get('p')!.y).toBe(NODE_HEIGHT + LEVEL_GAP);
});
