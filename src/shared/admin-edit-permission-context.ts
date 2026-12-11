import { createContext, useContext } from "react";

/**
 * Право редактирования текущего раздела. Нужно там, где элементы управления
 * лежат глубоко в дереве компонентов и передавать право вручную неудобно.
 */
export const AdminEditPermissionContext = createContext<boolean>(true);

export function useAdminEditPermission(): boolean {
  return useContext(AdminEditPermissionContext);
}
