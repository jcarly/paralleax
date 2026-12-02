import { useTranslation } from 'react-i18next';
import type { QspImportReport } from '@paralleax/shared';
import type { StoryImportReport } from './storyImportTypes';

export function StoryImportReportView({
  report,
  mode,
}: {
  report: StoryImportReport;
  mode: 'failure' | 'review' | 'imported';
}) {
  const { t } = useTranslation();
  const truncated = report.warningCount + report.errorCount > report.issues.length;
  return (
    <div className="choicescript-import-result">
      <div className="story-import-report-heading">
        <p>{t(`library.import.${mode}Description`)}</p>
        <button
          className="product-secondary"
          type="button"
          onClick={() => {
            downloadReport(report);
          }}
        >
          {t(truncated ? 'library.import.downloadPreview' : 'library.import.downloadReport')}
        </button>
      </div>
      <ImportReportCounts report={report} />
      {report.warningCount === 0 && report.errorCount === 0 ? (
        <p className="choicescript-import-clean">{t('library.import.noWarnings')}</p>
      ) : null}
      {truncated ? (
        <p role="status">{t('library.import.reportTruncated', { count: report.issues.length })}</p>
      ) : null}
      <ImportIssueList issues={report.issues} />
      {report.format === 'qsp' ? <QspCoverage report={report} /> : null}
    </div>
  );
}

function ImportReportCounts({ report }: { report: StoryImportReport }) {
  const { t } = useTranslation();
  const sourceCount = report.format === 'qsp' ? report.locationCount : report.sceneCount;
  const sourceLabel =
    report.format === 'qsp' ? 'library.import.qsp.locations' : 'library.import.scenes';
  return (
    <dl>
      <div>
        <dt>{t(sourceLabel)}</dt>
        <dd>{sourceCount}</dd>
      </div>
      <div>
        <dt>{t('library.import.interactions')}</dt>
        <dd>{report.interactionCount}</dd>
      </div>
      <div>
        <dt>{t('library.import.warnings')}</dt>
        <dd>{report.warningCount}</dd>
      </div>
      <div>
        <dt>{t('library.import.errors')}</dt>
        <dd>{report.errorCount}</dd>
      </div>
    </dl>
  );
}

function ImportIssueList({ issues }: { issues: StoryImportReport['issues'] }) {
  const { t } = useTranslation();
  if (issues.length === 0) {
    return null;
  }
  const counts = new Map<string, number>();
  return (
    <ul>
      {issues.map((issue) => {
        const identity = JSON.stringify(issue);
        const occurrence = counts.get(identity) ?? 0;
        counts.set(identity, occurrence + 1);
        return (
          <li key={`${identity}-${occurrence}`}>
            {t(`library.import.severity.${issue.severity}`)}: {issue.message}
            {issue.fileName !== undefined && issue.fileName !== '' ? ` · ${issue.fileName}` : ''}
            {issue.locationName !== undefined && issue.locationName !== ''
              ? ` · ${issue.locationName}`
              : ''}
            {issue.line !== undefined ? ` · ${t('library.import.line', { line: issue.line })}` : ''}
          </li>
        );
      })}
    </ul>
  );
}

function downloadReport(report: StoryImportReport) {
  const lines = report.issues.map(({ fileName, locationName, ...issue }) =>
    JSON.stringify({
      ...issue,
      ...(fileName === undefined ? {} : { file: fileName }),
      ...(locationName === undefined ? {} : { location: locationName }),
    }),
  );
  const url = URL.createObjectURL(
    new Blob([lines.join('\n'), lines.length ? '\n' : ''], {
      type: 'application/x-ndjson;charset=utf-8',
    }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = `${report.format}-import-report.jsonl`;
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 0);
}

function QspCoverage({ report }: { report: QspImportReport }) {
  const { t } = useTranslation();
  return (
    <div className="qsp-import-coverage">
      <b>{t('library.import.qsp.coverage.title')}</b>
      <p>{t('library.import.qsp.coverage.description')}</p>
      <ul>
        {report.coverage.map(({ feature, support, occurrences }) => (
          <li key={feature}>
            <span>{t(`library.import.qsp.coverage.features.${feature}`)}</span>
            <small className={`support-${support}`}>
              {t(`library.import.qsp.coverage.support.${support}`)}
              {occurrences > 0
                ? ` · ${t('library.import.qsp.coverage.occurrences', { count: occurrences })}`
                : ''}
            </small>
          </li>
        ))}
      </ul>
    </div>
  );
}
