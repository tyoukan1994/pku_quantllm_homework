import {createContext,useContext} from 'react'
export type Market = {
  a:string, sub:string, date:string, watch:string[],
  boot:{names:Record<string,string>,dates:string[]},
  setDate:(day:string)=>void, setA:(a:string)=>void, toggle:(code:string)=>void,
  go:(page:string,section?:string)=>void, choose:(a:string,b:string)=>void, setSub:(sub:string)=>void
}
export const Desk=createContext<Market|null>(null)
export const useDesk=()=>useContext(Desk)!

