export type RoadmapEntry = {
    version: string;
    summary: string;
    plannedDate: string;
    plannedChanges?: string[];
};

export const roadmapData: RoadmapEntry[] = [
    {
        version: '0.3.0',
        plannedDate: '12.2026',
        summary: 'Log Festival + Profile',
        plannedChanges: [
            'just read the summary brochacho.',
        ],
    }
];