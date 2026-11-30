import { useLocation, useNavigate } from 'react-router-dom';
import {
  PrototypeAuthPage,
  PrototypeDesignSystem,
  PrototypeStoryList,
} from './ParalleaxPrototypePages.js';
import { PrototypeStoryEditor } from './ParalleaxPrototypeEditor.js';
import { prototypeRoutes, type PrototypeRoute } from './ParalleaxPrototypeRoutes.js';
import './ParalleaxPrototype.css';

export function ParalleaxPrototype() {
  const location = useLocation();
  const navigate = useNavigate();
  const onNavigate = (route: PrototypeRoute) => void navigate(route);

  if (location.pathname === prototypeRoutes.login) {
    return <PrototypeAuthPage mode="login" onNavigate={onNavigate} />;
  }
  if (location.pathname === prototypeRoutes.register) {
    return <PrototypeAuthPage mode="register" onNavigate={onNavigate} />;
  }
  if (location.pathname === prototypeRoutes.stories) {
    return <PrototypeStoryList onNavigate={onNavigate} />;
  }
  if (location.pathname === prototypeRoutes.designSystem) {
    return <PrototypeDesignSystem onNavigate={onNavigate} />;
  }
  return <PrototypeStoryEditor onNavigate={onNavigate} />;
}
