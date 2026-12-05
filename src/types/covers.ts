export interface CoverCandidate {
  id: string;
  title: string;
  thumbnailDataUrl: string;
  fullCoverUrl?: string;
}

export interface CoverLookupBridge {
  readonly isNative: boolean;
  searchCovers: (query: string) => Promise<CoverCandidate[]>;
  resolveCoverDataUrl: (candidate: CoverCandidate) => Promise<string | null>;
  extractAppIcon?: (launchTarget: string) => Promise<string | null>;
  searchAppIcons?: (
    query: string,
    launchTarget?: string
  ) => Promise<CoverCandidate[]>;
}
