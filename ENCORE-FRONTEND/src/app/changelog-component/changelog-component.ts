import { Component, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { VersionService } from '../services/version-service';

@Component({
  selector: 'app-changelog-component',
  styleUrl: './changelog-component.css',
  templateUrl: './changelog-component.html',
})
export class ChangelogComponent {
  private versionService = inject(VersionService);
  private platformId = inject(PLATFORM_ID);

  activeTab: string = 'alpha';
  entries = this.versionService.getChangelogEntries();
  roadmap = this.versionService.getRoadmapEntries();
  currentVersion = this.versionService.getVersion();
  displayVersion = this.versionService.getDisplayVersion();

  scrollToVersion(version: string): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const element = document.getElementById(`release-${version}`);
    element?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}