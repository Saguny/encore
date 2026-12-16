import { Service, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { changelogData, ChangelogEntry } from '../changelog-component/update-data';
import { roadmapData, RoadmapEntry } from '../changelog-component/roadmap-data';

@Service()
export class VersionService {
    private platformId = inject(PLATFORM_ID);

    private version: string = '0.4.0';
    private summary: string;

    constructor() {
        const displayVersion = this.getDisplayVersion();
        const matchedEntry = changelogData.find((entry) => entry.version === displayVersion) ?? changelogData[0];

        this.summary = matchedEntry?.summary ?? '';
    }

    getVersion(): string {
        return this.version;
    }

    getDisplayVersion(): string {
        const parts = this.version.split('.');
        if (parts.length < 2) return this.version;
        return `${parts[0]}.${parts[1]}.0`;
    }

    getUpdateSummary(): string {
        return this.summary;
    }

    getChangelogEntries(): ChangelogEntry[] {
        return changelogData;
    }

    getRoadmapEntries(): RoadmapEntry[] {
        return roadmapData;
    }

    shouldShowUpdateOverlay(): boolean {
        if (!isPlatformBrowser(this.platformId)) return false;

        const lastVersion = localStorage.getItem("last-version");
        if (!lastVersion) return true;

        const currentParts = this.version.split('.');
        const lastParts = lastVersion.split('.');

        if (currentParts[0] !== lastParts[0]) {
            return true;
        }

        if (currentParts[1] !== lastParts[1]) {
            return true;
        }

        return false;
    }

    acknowledgeCurrentVersion(): void {
        if (!isPlatformBrowser(this.platformId)) return;
        localStorage.setItem("last-version", this.version);
    }
}