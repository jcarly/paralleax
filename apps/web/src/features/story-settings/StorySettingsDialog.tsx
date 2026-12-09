import { StorySettingsIcon } from './StorySettingsIcon';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FieldHelpTooltip } from '../../components/FieldHelpTooltip';
import { handleModalDialogKeyDown } from '../../components/modalDialogKeyboard';
import { ModalPortal } from '../../components/ModalPortal';
import { StoryAccessSettings } from './StoryAccessSettings';
import '../../pages/ProductPages.css';
import './storySettings.css';

export type StorySettingsTab = 'properties' | 'access';

interface StorySettingsDialogProps {
  storyId: string;
  startDateTime: string;
  initialTab: StorySettingsTab;
  canManageAccess: boolean;
  onSaveStartDateTime: (startDateTime: string) => Promise<boolean>;
  onClose: () => void;
}

type StorySettingsDialogViewProps = Omit<StorySettingsDialogProps, 'startDateTime'> & {
  activeTab: StorySettingsTab;
  draftStartDateTime: string;
  propertiesStatus: 'idle' | 'saving' | 'saved' | 'error';
  onTabChange: (tab: StorySettingsTab) => void;
  onStartDateTimeChange: (startDateTime: string) => void;
  onSaveProperties: () => void;
};

export function StorySettingsDialog(props: StorySettingsDialogProps) {
  const [activeTab, setActiveTab] = useState(props.initialTab);
  const [draftStartDateTime, setDraftStartDateTime] = useState(props.startDateTime);
  const [propertiesStatus, setPropertiesStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>(
    'idle',
  );
  const saveProperties = () => {
    void saveStoryProperties({
      status: propertiesStatus,
      draftStartDateTime,
      startDateTime: props.startDateTime,
      onSaveStartDateTime: props.onSaveStartDateTime,
      setStatus: setPropertiesStatus,
    });
  };
  return (
    <StorySettingsDialogView
      {...props}
      activeTab={activeTab}
      draftStartDateTime={draftStartDateTime}
      propertiesStatus={propertiesStatus}
      onTabChange={setActiveTab}
      onStartDateTimeChange={(value) => {
        setDraftStartDateTime(value);
        setPropertiesStatus('idle');
      }}
      onSaveProperties={saveProperties}
    />
  );
}

function StorySettingsDialogView(props: StorySettingsDialogViewProps) {
  return (
    <ModalPortal
      onDialogKeyDown={(event) => {
        handleModalDialogKeyDown(event, props.onClose);
      }}
    >
      <div className="modal-backdrop product-page" role="presentation">
        <section
          className="new-story-dialog story-settings-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="story-settings-title"
        >
          <StorySettingsHeader onClose={props.onClose} />
          <StorySettingsTabs
            initialTab={props.initialTab}
            canManageAccess={props.canManageAccess}
            activeTab={props.activeTab}
            onTabChange={props.onTabChange}
          />
          <StorySettingsContent props={props} />
        </section>
      </div>
    </ModalPortal>
  );
}

function StorySettingsHeader({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <header className="story-settings-header">
      <span className="story-settings-heading-icon" aria-hidden="true">
        <StorySettingsIcon />
      </span>
      <div>
        <h2 id="story-settings-title">{t('storySettings.title')}</h2>
      </div>
      <button
        className="product-ghost compact story-settings-close"
        type="button"
        aria-label={t('storySettings.close')}
        onClick={onClose}
      >
        ×
      </button>
    </header>
  );
}

function StorySettingsTabs({
  initialTab,
  canManageAccess,
  activeTab,
  onTabChange,
}: Pick<
  StorySettingsDialogViewProps,
  'initialTab' | 'canManageAccess' | 'activeTab' | 'onTabChange'
>) {
  const { t } = useTranslation();
  const tabs: StorySettingsTab[] = canManageAccess ? ['properties', 'access'] : ['properties'];
  return (
    <div className="story-settings-tabs" role="tablist" aria-label={t('storySettings.tabs')}>
      {tabs.map((tab) => (
        <button
          key={tab}
          id={`story-settings-${tab}-tab`}
          type="button"
          role="tab"
          aria-controls={`story-settings-${tab}-panel`}
          aria-selected={activeTab === tab}
          className={activeTab === tab ? 'active' : ''}
          data-modal-autofocus={initialTab === 'access' && tab === 'access' ? '' : undefined}
          onClick={() => {
            onTabChange(tab);
          }}
        >
          {t(`storySettings.${tab}`)}
        </button>
      ))}
    </div>
  );
}

function StorySettingsContent({ props }: { props: StorySettingsDialogViewProps }) {
  return (
    <div className="story-settings-content">
      {props.activeTab === 'properties' ? (
        <StoryPropertiesPanel
          draftStartDateTime={props.draftStartDateTime}
          status={props.propertiesStatus}
          onChange={props.onStartDateTimeChange}
          onSave={props.onSaveProperties}
        />
      ) : props.canManageAccess ? (
        <section
          id="story-settings-access-panel"
          role="tabpanel"
          aria-labelledby="story-settings-access-tab"
        >
          <StoryAccessSettings storyId={props.storyId} />
        </section>
      ) : null}
    </div>
  );
}

function StoryPropertiesPanel({
  draftStartDateTime,
  status,
  onChange,
  onSave,
}: {
  draftStartDateTime: string;
  status: StorySettingsDialogViewProps['propertiesStatus'];
  onChange: (value: string) => void;
  onSave: () => void;
}) {
  const { t } = useTranslation();
  return (
    <section
      id="story-settings-properties-panel"
      role="tabpanel"
      aria-labelledby="story-settings-properties-tab"
      className="story-settings-properties"
    >
      <h3>{t('storySettings.properties')}</h3>
      <p>{t('storySettings.propertiesDescription')}</p>
      <div className="story-settings-properties-fields">
        <div className="form-field form-field--standard">
          <div className="field-label-with-help">
            <label htmlFor="story-settings-start-date-time">{t('editor.storyStartDateTime')}</label>
            <FieldHelpTooltip
              label={t('editor.storyStartDateTime')}
              help={t('storySettings.startDateTimeHelp')}
            />
          </div>
          <input
            className="form-control form-control--standard"
            id="story-settings-start-date-time"
            data-modal-autofocus
            type="datetime-local"
            value={draftStartDateTime}
            disabled={status === 'saving'}
            onChange={(event) => {
              onChange(event.target.value);
            }}
            onBlur={() => {
              onSave();
            }}
          />
        </div>
        <StoryPropertiesSaveStatus status={status} />
      </div>
    </section>
  );
}

function StoryPropertiesSaveStatus({
  status,
}: {
  status: StorySettingsDialogViewProps['propertiesStatus'];
}) {
  const { t } = useTranslation();
  if (status === 'saving') {
    return (
      <p className="product-help" role="status">
        {t('storySettings.saving')}
      </p>
    );
  }
  if (status === 'error') {
    return (
      <p className="form-error" role="alert">
        {t('storySettings.saveFailed')}
      </p>
    );
  }
  if (status === 'saved') {
    return (
      <p className="form-success" role="status">
        {t('storySettings.saved')}
      </p>
    );
  }
  return null;
}

async function saveStoryProperties({
  status,
  draftStartDateTime,
  startDateTime,
  onSaveStartDateTime,
  setStatus,
}: {
  status: StorySettingsDialogViewProps['propertiesStatus'];
  draftStartDateTime: string;
  startDateTime: string;
  onSaveStartDateTime: StorySettingsDialogProps['onSaveStartDateTime'];
  setStatus: (status: StorySettingsDialogViewProps['propertiesStatus']) => void;
}) {
  if (status === 'saving' || draftStartDateTime === startDateTime) {
    return;
  }
  setStatus('saving');
  setStatus((await onSaveStartDateTime(draftStartDateTime)) ? 'saved' : 'error');
}
