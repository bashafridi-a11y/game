import { describe } from 'vitest';
import { PART_ONE } from '../src/entities/story/partOne';
import { chapterTests } from './storyDriver';

describe('playing Part One of the story', () => chapterTests(PART_ONE));
