import { Service, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';

@Service()
export class TitleService {
  private title = inject(Title);

  setTitle(newTitle: string): void {
    this.title.setTitle(`${newTitle} ★ ENCORE`);
  }
}
