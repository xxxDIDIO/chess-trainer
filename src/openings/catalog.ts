import { ITALIAN, type OpeningCourse } from "./italian";

/** Add another file next to italian.ts and put it in this list. */
export const OPENING_COURSES: OpeningCourse[] = [ITALIAN];

export function courseById(id: string): OpeningCourse | undefined {
  return OPENING_COURSES.find((course) => course.id === id);
}
