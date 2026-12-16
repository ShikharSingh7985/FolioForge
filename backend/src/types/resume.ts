export interface ResumeLine {
  text: string;
  links: string[];
  x: number;
  y: number;
  size: number;
  column: "main" | "right";
}

export interface ResumePage {
  number: number;
  height: number;
  lines: ResumeLine[];
}

export interface ProcessingWarning {
  code: "PAGES_WITHOUT_TEXT" | "NAME_NOT_IDENTIFIED";
  message: string;
  pages?: number[];
}
