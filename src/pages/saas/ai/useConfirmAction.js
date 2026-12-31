import { createContext, useContext } from "react";
export const Confirm = createContext(null);
export const useConfirmAction = () => useContext(Confirm);
