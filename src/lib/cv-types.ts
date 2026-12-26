/**
 * The CV and portfolio data as the pages, the PDFs and the editors see it (loaded by src/lib/resume-data.ts and
 * src/lib/portfolio-data.ts, validated by src/lib/record-validation.ts).
 */

export interface IWebsites {
  GitHub?: string;
  LinkedIn?: string;
  Website?: string;
}

export interface IPersonalInfo {
  _id?: string;
  fullName: string;
  birthday?: string;
  photoSrc: any;
  address: string;
  /** Blank in the public audience; only the admin's own data and :owner PDFs carry it. */
  phone: string;
  email: string;
  summary: string;
  websites?: IWebsites;
  /** The title line: "<title> · <titleAt>". */
  title?: string;
  titleAt?: string;
}

export interface IExpWebsite {
  name: string;
  link: string;
}

/** One dated CV entry; each collection uses the fields it needs. */
export interface IExperience {
  _id?: number;
  title: string;
  titleAdd?: string;
  titleLink?: string;
  isVisible: boolean;
  place?: string;
  placeLink?: string;
  placeLocation?: string;
  date?: number;
  startDate?: number;
  endDate?: number;
  description?: string;
  topic?: string;
  grade?: string;
  grades?: string;
  websites?: IExpWebsite[];
  issuer?: string;
  issuerLink?: string;
  credentialId?: string;
  credentialLink?: string;
  conference?: string;
  conferenceLink?: string;
  workType?: string;
  /** "C / RTOS / CAN": the stack line. */
  stack?: string;
  /** false: the owner left it out of the one-page PDF. */
  onePage?: boolean;
}

export interface IJobExperience extends IExperience { place: string }
export interface IEduExperience extends IExperience { place: string }
export interface IInternship extends IExperience { place: string }
export interface IProject extends IExperience {}
export interface IPublication extends IExperience { date: number; conference: string; conferenceLink: string }
export interface ICertification extends IExperience {
  date: number; issuer: string; issuerLink: string; credentialId: string; credentialLink: string;
}

/** A ranked row: languages, hobbies. */
export interface ISkill {
  _id?: string;
  title: string;
  order: number;
  isVisible: boolean;
}
export interface ILanguage extends ISkill { level: string }
export interface IHobby extends ISkill {}
export interface ISimpleSkills extends IExperience { description: string }

export interface IResumeSection { name: string; isVisible: boolean; order: number; onePage?: boolean }

export interface IResumeProps {
  isAdmin?: boolean;
  resumeSections: any;
  personalInfo: IPersonalInfo;
  jobExperience: IJobExperience[];
  education: IEduExperience[];
  internships: IInternship[];
  skills: ISimpleSkills;
  languages: ILanguage[];
  certifications: ICertification[];
  publications: IPublication[];
  projects: IProject[];
  hobbies: IHobby[];
}

export interface IPortfolioExperience {
  _id?: string;
  _rev?: string;
  /** The CV collection the experience comes from (src/lib/portfolio-data.ts). */
  kind?: 'job' | 'education' | 'internship' | 'project';
  experience: IExperience;
  description: string;
}
