import { describe } from 'vitest';
import { PART_TWO } from '../src/entities/story/partTwo';
import { chapterTests } from './storyDriver';

describe('playing Part Two of the story', () => chapterTests(PART_TWO));
