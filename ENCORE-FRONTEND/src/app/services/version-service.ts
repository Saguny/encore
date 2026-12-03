import { Service } from '@angular/core';

@Service()
export class VersionService {
    version: string = '0.2.0';

    getVersion(): string {
        return this.version;
    }
}
