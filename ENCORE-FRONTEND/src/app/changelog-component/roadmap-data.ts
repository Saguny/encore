export type RoadmapEntry = {
    version: string;
    summary: string;
    plannedDate: string;
    plannedChanges?: string[];
};

export const roadmapData: RoadmapEntry[] = [];
