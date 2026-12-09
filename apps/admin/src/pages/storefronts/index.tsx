import { type FormEvent, useCallback, useEffect, useState } from 'react';
import {
  requireAdminApiList,
  type AdminStorefrontProductRecord,
  type AdminStorefrontRecord,
} from '../../lib/admin-api';
import { useAdminAuth, type GuardedAdminPage } from '../../modules/auth/admin-auth';
import { callAdminApi } from '../../modules/auth/admin-api-session';
import {
  AdminAlert,
  AdminButton,
  AdminConfirmDialog,
  AdminField,
  AdminPage,
  AdminPanel,
  AdminState,
  ClinicalReviewNav,
  CopyableId,
  StatusBadge,
  formatAmount,
  humanizeStatus,
  messageFromUnknown,
  returnedLabel,
  textOrMissing,
} from '../../modules/ui/admin-console';

const StorefrontsPage: GuardedAdminPage = () => {
  const { authorizedRequest, session } = useAdminAuth();
  const [district, setDistrict] = useState('');
  const [storefronts, setStorefronts] = useState<AdminStorefrontRecord[]>([]);
  const [selectedStorefront, setSelectedStorefront] = useState<AdminStorefrontRecord>();
  const [products, setProducts] = useState<AdminStorefrontProductRecord[]>([]);
  const [rejectionReason, setRejectionReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [busyKey, setBusyKey] = useState<string>();
  const [confirmReject, setConfirmReject] = useState<{
    storefrontId: string;
    productId: string;
    productName: string;
  }>();
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();

  const loadStorefronts = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      const next = await authorizedRequest((token) =>
        callAdminApi(token, async (api) => {
          const rows = await api.storefronts.list(district.trim() || undefined);
          return requireAdminApiList<AdminStorefrontRecord>(rows, 'Storefront list');
        }),
      );
      setStorefronts([...next]);
    } catch (caught) {
      setStorefronts([]);
      setError(messageFromUnknown(caught, 'Storefronts could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, [authorizedRequest, district]);

  useEffect(() => {
    void loadStorefronts();
  }, [loadStorefronts]);

  async function openCatalog(storefront: AdminStorefrontRecord) {
    setSelectedStorefront(storefront);
    setLoadingCatalog(true);
    setError(undefined);
    try {
      const catalog = await authorizedRequest((token) =>
        callAdminApi(token, async (api) => {
          const rows = await api.storefronts.listCatalog(storefront.id, {
            includeUnapproved: true,
            includeInactive: true,
          });
          return requireAdminApiList<AdminStorefrontProductRecord>(rows, 'Storefront catalog');
        }),
      );
      setProducts([...catalog]);
    } catch (caught) {
      setProducts([]);
      setError(messageFromUnknown(caught, 'Storefront catalog could not be loaded.'));
    } finally {
      setLoadingCatalog(false);
    }
  }

  async function updateApproval(
    storefrontId: string,
    productId: string,
    status: 'approved' | 'rejected' | 'pending_review',
  ) {
    const key = `${productId}:${status}`;
    setBusyKey(key);
    setError(undefined);
    setNotice(undefined);
    try {
      const updated = await authorizedRequest((token) =>
        callAdminApi(token, (api) =>
          api.storefronts.updateProductApproval(storefrontId, productId, {
            status,
            reviewerId: session?.user.id,
            ...(status === 'rejected' && rejectionReason.trim()
              ? { rejectionReason: rejectionReason.trim() }
              : {}),
          }),
        ),
      );
      setProducts((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setNotice(`Product ${updated.name || updated.id} set to ${humanizeStatus(updated.approvalStatus)}.`);
      setRejectionReason('');
    } catch (caught) {
      setError(messageFromUnknown(caught, 'Product approval update failed.'));
    } finally {
      setBusyKey(undefined);
      setConfirmReject(undefined);
    }
  }

  function onFilterSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void loadStorefronts();
  }

  return (
    <AdminPage
      title="Storefronts & Product Approval"
      description="Inspect registered health and wellness storefronts and approve or reject products before public sale."
      subnav={<ClinicalReviewNav active="storefronts" />}
      actions={
        <AdminButton disabled={loading} onClick={() => void loadStorefronts()}>
          {loading ? 'Refreshing...' : 'Refresh'}
        </AdminButton>
      }
    >
      {error ? <AdminAlert tone="error" message={error} /> : null}
      {notice ? <AdminAlert tone="success" message={notice} /> : null}

      <AdminPanel>
        <form onSubmit={onFilterSubmit} className="ln-form-grid">
          <AdminField label="District filter">
            <input
              className="ln-input"
              value={district}
              onChange={(event) => setDistrict(event.target.value)}
              placeholder="e.g. medsphere, herbalnest, vively"
            />
          </AdminField>
          <div className="ln-toolbar" style={{ marginBottom: 0 }}>
            <AdminButton type="submit" variant="primary" disabled={loading}>
              Filter storefronts
            </AdminButton>
            <span style={{ color: 'var(--ln-muted)', fontSize: 12, fontWeight: 700 }}>
              {returnedLabel(storefronts.length, 'storefronts')}
            </span>
          </div>
        </form>
      </AdminPanel>

      {loading && storefronts.length === 0 ? (
        <AdminState title="Loading storefronts" detail="Fetching registered storefronts from the commerce API." />
      ) : null}

      {!loading && !error && storefronts.length === 0 ? (
        <AdminState
          title="No storefronts found"
          detail="No storefronts matched the current district filter."
        />
      ) : null}

      {storefronts.length > 0 ? (
        <div className="ln-split">
          <div className="ln-table-wrap">
            <table className="ln-table">
              <thead>
                <tr>
                  <th>Storefront</th>
                  <th>District &amp; Type</th>
                  <th>Verified</th>
                  <th>Catalog</th>
                </tr>
              </thead>
              <tbody>
                {storefronts.map((store) => {
                  const selected = selectedStorefront?.id === store.id;
                  return (
                    <tr key={store.id} data-selected={selected ? 'true' : 'false'}>
                      <td>
                        <div style={{ fontWeight: 700 }}>{store.name || store.id}</div>
                        <div className="ln-mono" style={{ color: 'var(--ln-muted)', marginTop: 2 }}>
                          {store.id}
                        </div>
                      </td>
                      <td>
                        <div>{textOrMissing(store.district)}</div>
                        <div style={{ color: 'var(--ln-muted)', fontSize: 12 }}>
                          {humanizeStatus(store.type)}
                        </div>
                      </td>
                      <td>
                        <StatusBadge
                          status={store.verified ? 'verified' : 'pending'}
                          label={store.verified ? 'Verified' : 'Unverified'}
                        />
                      </td>
                      <td>
                        <AdminButton
                          size="sm"
                          tone={selected ? 'selected' : 'default'}
                          onClick={() => void openCatalog(store)}
                        >
                          {selected ? 'Inspecting' : 'Inspect catalog'}
                        </AdminButton>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="ln-split-sticky">
            {selectedStorefront ? (
              <AdminPanel
                title={selectedStorefront.name || selectedStorefront.id}
                meta={`District: ${textOrMissing(selectedStorefront.district)} · Owner: ${textOrMissing(selectedStorefront.ownerId)}`}
                actions={
                  <AdminButton size="sm" disabled={loadingCatalog} onClick={() => void openCatalog(selectedStorefront)}>
                    {loadingCatalog ? 'Loading...' : 'Reload catalog'}
                  </AdminButton>
                }
              >
                <div style={{ marginBottom: 14 }}>
                  <AdminField label="Rejection reason (used if rejecting a product)">
                    <input
                      className="ln-input"
                      value={rejectionReason}
                      onChange={(event) => setRejectionReason(event.target.value)}
                      placeholder="Optional compliance note"
                    />
                  </AdminField>
                </div>

                {loadingCatalog ? (
                  <AdminState title="Loading catalog" detail="Including unapproved and inactive SKUs." />
                ) : products.length === 0 ? (
                  <AdminState title="No products listed" detail="This storefront has no products in its catalog." />
                ) : (
                  <div style={{ display: 'grid', gap: 10 }}>
                    {products.map((product) => (
                      <div
                        key={product.id}
                        style={{
                          padding: 14,
                          border: '1px solid var(--ln-border)',
                          borderRadius: 8,
                          background: '#FAFBF9',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                            gap: 8,
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 700 }}>{product.name || product.id}</div>
                            <CopyableId value={product.id} />
                          </div>
                          <StatusBadge status={product.approvalStatus} />
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: 12,
                            marginTop: 8,
                            fontSize: 12,
                            color: 'var(--ln-ink-secondary)',
                          }}
                        >
                          <span className="ln-mono">
                            Price: {formatAmount(product.price, product.currency || 'NGN')}
                          </span>
                          <span className="ln-mono">Stock: {textOrMissing(product.stock)}</span>
                          <span>Rx required: {product.requiresPrescription ? 'Yes' : 'No'}</span>
                        </div>

                        {product.rejectionReason ? (
                          <div style={{ marginTop: 6, fontSize: 12, color: 'var(--ln-danger-ink)' }}>
                            Rejection reason: {product.rejectionReason}
                          </div>
                        ) : null}

                        <div className="ln-toolbar" style={{ marginTop: 10, marginBottom: 0 }}>
                          <AdminButton
                            size="sm"
                            variant="primary"
                            disabled={Boolean(busyKey)}
                            onClick={() => void updateApproval(selectedStorefront.id, product.id, 'approved')}
                          >
                            {busyKey === `${product.id}:approved` ? 'Approving...' : 'Approve'}
                          </AdminButton>
                          <AdminButton
                            size="sm"
                            variant="danger"
                            disabled={Boolean(busyKey)}
                            onClick={() =>
                              setConfirmReject({
                                storefrontId: selectedStorefront.id,
                                productId: product.id,
                                productName: product.name || product.id,
                              })
                            }
                          >
                            Reject
                          </AdminButton>
                          <AdminButton
                            size="sm"
                            disabled={Boolean(busyKey)}
                            onClick={() => void updateApproval(selectedStorefront.id, product.id, 'pending_review')}
                          >
                            Hold for review
                          </AdminButton>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </AdminPanel>
            ) : (
              <AdminState
                title="Select a storefront"
                detail="Choose any storefront on the left to inspect all products—including unapproved SKUs—and approve or reject them."
              />
            )}
          </div>
        </div>
      ) : null}

      <AdminConfirmDialog
        open={Boolean(confirmReject)}
        title="Reject product for sale?"
        detail={
          confirmReject
            ? `This will mark "${confirmReject.productName}" as rejected and block public checkout.`
            : ''
        }
        confirmLabel="Reject product"
        destructive
        busy={Boolean(busyKey)}
        onCancel={() => setConfirmReject(undefined)}
        onConfirm={() => {
          if (confirmReject) {
            void updateApproval(confirmReject.storefrontId, confirmReject.productId, 'rejected');
          }
        }}
      />
    </AdminPage>
  );
};

StorefrontsPage.requiredRoles = ['admin'];

export default StorefrontsPage;
