import type { Person } from '../types';

export const NODE_WIDTH = 200;
export const NODE_HEIGHT = 168;
export const SPOUSE_GAP = 44;
export const SIBLING_GAP = 32;
export const SUBTREE_GAP = 72;
export const LEVEL_GAP = 72;
export const TREE_PADDING = 40;

export interface PositionedPerson {
  id: string;
  x: number;
  y: number;
  depth: number;
}

export interface SpouseLink {
  a: string;
  b: string;
}

export interface ChildGroupLink {
  parentIds: string[];
  childIds: string[];
}

export interface TreeLayout {
  nodes: PositionedPerson[];
  spouseLinks: SpouseLink[];
  childGroups: ChildGroupLink[];
  width: number;
  height: number;
}

interface RelativeNode {
  id: string;
  x: number;
  depth: number;
}

interface Subtree {
  anchorId: string;
  width: number;
  nodes: RelativeNode[];
  spouseLinks: SpouseLink[];
  childGroups: ChildGroupLink[];
}

function birthKey(person: Person): string {
  return person.dateOfBirth || '9999-99-99';
}

function comparePeople(a: Person, b: Person): number {
  return birthKey(a).localeCompare(birthKey(b)) || a.displayName.localeCompare(b.displayName);
}

export function buildTreeLayout(people: Person[]): TreeLayout {
  const peopleById = new Map(people.map((person) => [person.id, person]));
  const placed = new Set<string>();

  const hasExistingParents = (person: Person) =>
    person.parentIds.some((id) => id !== person.id && peopleById.has(id));

  const hasChildren = (person: Person) =>
    people.some((other) => other.id !== person.id && other.parentIds.includes(person.id));

  const buildSubtree = (anchorId: string): Subtree | null => {
    const anchor = peopleById.get(anchorId);
    if (!anchor || placed.has(anchorId)) return null;

    // A family unit is the anchor plus any unplaced spouses who do not have
    // parents of their own; spouses with parents are shown under those parents.
    const members: Person[] = [anchor];
    placed.add(anchor.id);
    for (const spouseId of anchor.spouseIds) {
      if (placed.has(spouseId)) continue;
      const spouse = peopleById.get(spouseId);
      if (!spouse) continue;
      if (hasExistingParents(spouse)) continue;
      members.push(spouse);
      placed.add(spouseId);
    }

    const memberIds = new Set(members.map((member) => member.id));
    const spouseLinks: SpouseLink[] = [];
    for (let index = 0; index < members.length - 1; index += 1) {
      spouseLinks.push({ a: members[index].id, b: members[index + 1].id });
    }

    const unitWidth = members.length * NODE_WIDTH + (members.length - 1) * SPOUSE_GAP;

    const children = people
      .filter((person) => !placed.has(person.id) && person.parentIds.some((id) => memberIds.has(id)))
      .sort(comparePeople);

    const childSubtrees: Subtree[] = [];
    for (const child of children) {
      const subtree = buildSubtree(child.id);
      if (subtree) childSubtrees.push(subtree);
    }

    const childrenWidth =
      childSubtrees.length > 0
        ? childSubtrees.reduce((sum, subtree) => sum + subtree.width, 0) +
          SIBLING_GAP * (childSubtrees.length - 1)
        : 0;
    const width = Math.max(unitWidth, childrenWidth);

    const nodes: RelativeNode[] = [];
    const unitLeft = (width - unitWidth) / 2;
    members.forEach((member, index) => {
      nodes.push({ id: member.id, x: unitLeft + index * (NODE_WIDTH + SPOUSE_GAP), depth: 0 });
    });

    const links: SpouseLink[] = [...spouseLinks];
    const groups: ChildGroupLink[] = [];

    if (childSubtrees.length > 0) {
      let cursor = (width - childrenWidth) / 2;
      const childIds: string[] = [];
      for (const child of childSubtrees) {
        for (const node of child.nodes) {
          nodes.push({ ...node, x: node.x + cursor, depth: node.depth + 1 });
        }
        links.push(...child.spouseLinks);
        groups.push(...child.childGroups);
        childIds.push(child.anchorId);
        cursor += child.width + SIBLING_GAP;
      }
      groups.push({ parentIds: members.map((member) => member.id), childIds });
    }

    return { anchorId: anchor.id, width, nodes, spouseLinks: links, childGroups: groups };
  };

  const roots = people
    .filter((person) => !hasExistingParents(person))
    .sort((a, b) => Number(hasChildren(b)) - Number(hasChildren(a)) || comparePeople(a, b));

  const subtrees: Subtree[] = [];
  for (const root of roots) {
    if (placed.has(root.id)) continue;
    const subtree = buildSubtree(root.id);
    if (subtree) subtrees.push(subtree);
  }
  // Any remaining people (for example in a cycle with no root) still get placed.
  for (const person of people) {
    if (placed.has(person.id)) continue;
    const subtree = buildSubtree(person.id);
    if (subtree) subtrees.push(subtree);
  }

  const nodes: PositionedPerson[] = [];
  const spouseLinks: SpouseLink[] = [];
  const childGroups: ChildGroupLink[] = [];
  let cursor = TREE_PADDING;
  let maxDepth = 0;

  for (const subtree of subtrees) {
    for (const node of subtree.nodes) {
      nodes.push({
        id: node.id,
        x: cursor + node.x,
        y: TREE_PADDING + node.depth * (NODE_HEIGHT + LEVEL_GAP),
        depth: node.depth
      });
      maxDepth = Math.max(maxDepth, node.depth);
    }
    spouseLinks.push(...subtree.spouseLinks);
    childGroups.push(...subtree.childGroups);
    cursor += subtree.width + SUBTREE_GAP;
  }

  const width =
    subtrees.length > 0
      ? cursor - SUBTREE_GAP + TREE_PADDING
      : NODE_WIDTH + TREE_PADDING * 2;
  const height = maxDepth * (NODE_HEIGHT + LEVEL_GAP) + NODE_HEIGHT + TREE_PADDING * 2;

  return { nodes, spouseLinks, childGroups, width, height };
}
