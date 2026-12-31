import Link from "next/link";
import {Header} from "./header";
import {Footer} from "./footer";
import {headerCities} from "@/lib/header-cities";
import type {CityDashboardData} from "@/lib/types";

export function ResearchShell({cities,children,active}:{cities:CityDashboardData[];children:React.ReactNode;active:string}){
  return <><Header cities={headerCities(cities)}/><main id="main-content" tabIndex={-1} className="research">
    <nav aria-label="Research tools">{[["/history","Compare price history"],["/monthly","Monthly releases"],["/burger-inflation","Affordability"],["/widgets","Widgets"],["/press","Press room"]].map(([url,name])=><Link key={url} href={url} aria-current={active===url?"page":undefined}>{name}</Link>)}</nav>
    {children}
  </main><Footer/></>;
}
